import { createSign } from "node:crypto";
import { z } from "zod";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const DRIVE_TIMEOUT_MS = 10_000;

const serviceAccountSchema = z.object({
  client_email: z.string().min(1),
  private_key: z.string().min(1),
  token_uri: z.string().optional(),
});

const driveFileSchema = z.object({
  id: z.string().min(1),
  webViewLink: z.string().optional(),
});

const driveListSchema = z.object({
  files: z.array(driveFileSchema).default([]),
});

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function getDriveConfig(): { clientEmail: string; privateKey: string; tokenUri: string; rootFolderId: string } {
  const encodedJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const rootFolderId = process.env.GDRIVE_SOCIAL_ARCHIVE_FOLDER_ID;

  if (!encodedJson || !rootFolderId) {
    throw new Error("Missing GOOGLE_SERVICE_ACCOUNT_JSON or GDRIVE_SOCIAL_ARCHIVE_FOLDER_ID");
  }

  const decodedText = Buffer.from(encodedJson, "base64").toString("utf8");
  const credentials = serviceAccountSchema.parse(JSON.parse(decodedText));

  return {
    clientEmail: credentials.client_email,
    privateKey: credentials.private_key,
    tokenUri: credentials.token_uri ?? DEFAULT_TOKEN_URI,
    rootFolderId,
  };
}

async function fetchDriveAccessToken(config: { clientEmail: string; privateKey: string; tokenUri: string }): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = toBase64Url(
    JSON.stringify({
      iss: config.clientEmail,
      scope: DRIVE_SCOPE,
      aud: config.tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    })
  );

  const signingInput = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = toBase64Url(signer.sign(config.privateKey));

  const response = await fetch(config.tokenUri, {
    method: "POST",
    signal: AbortSignal.timeout(DRIVE_TIMEOUT_MS),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${signingInput}.${signature}`,
    }),
  });

  if (!response.ok) {
    throw new Error(`Google OAuth token exchange failed with HTTP ${response.status}`);
  }

  const tokenPayload = z.object({ access_token: z.string().min(1) }).parse(await response.json());
  return tokenPayload.access_token;
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, String.raw`\\`).replace(/'/g, String.raw`\'`);
}

async function queryDriveFiles(accessToken: string, query: string): Promise<Array<{ id: string; webViewLink?: string }>> {
  const url = new URL(DRIVE_FILES_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,webViewLink)");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");

  const response = await fetch(url.toString(), {
    method: "GET",
    signal: AbortSignal.timeout(DRIVE_TIMEOUT_MS),
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Google Drive list failed with HTTP ${response.status}`);
  }

  return driveListSchema.parse(await response.json()).files;
}

async function ensureEditionFolder(accessToken: string, rootFolderId: string, edition: string): Promise<string> {
  const safeEdition = escapeDriveQueryLiteral(edition);
  const safeRoot = escapeDriveQueryLiteral(rootFolderId);
  const existing = await queryDriveFiles(
    accessToken,
    `mimeType = 'application/vnd.google-apps.folder' and name = '${safeEdition}' and '${safeRoot}' in parents and trashed = false`
  );

  if (existing[0]) {
    return existing[0].id;
  }

  const createUrl = new URL(DRIVE_FILES_URL);
  createUrl.searchParams.set("supportsAllDrives", "true");
  createUrl.searchParams.set("fields", "id");

  const response = await fetch(createUrl.toString(), {
    method: "POST",
    signal: AbortSignal.timeout(DRIVE_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: edition,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootFolderId],
    }),
  });

  if (!response.ok) {
    throw new Error(`Google Drive folder creation failed with HTTP ${response.status}`);
  }

  return driveFileSchema.parse(await response.json()).id;
}

export async function uploadToSharedDrive(input: {
  edition: string;
  filename: string;
  contentType: "image/jpeg" | "image/png";
  buffer: Buffer;
}): Promise<{ fileId: string; webViewLink: string | null }> {
  const config = getDriveConfig();
  const accessToken = await fetchDriveAccessToken(config);
  const editionFolderId = await ensureEditionFolder(accessToken, config.rootFolderId, input.edition);

  const safeName = escapeDriveQueryLiteral(input.filename);
  const safeFolder = escapeDriveQueryLiteral(editionFolderId);
  const existingFiles = await queryDriveFiles(accessToken, `name = '${safeName}' and '${safeFolder}' in parents and trashed = false`);

  if (existingFiles[0]) {
    return {
      fileId: existingFiles[0].id,
      webViewLink: existingFiles[0].webViewLink ?? null,
    };
  }

  const boundary = `devbcn_drive_${Date.now()}`;
  const metadataPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({
      name: input.filename,
      parents: [editionFolderId],
    })}\r\n`,
    "utf8"
  );
  const mediaHeader = Buffer.from(`--${boundary}\r\nContent-Type: ${input.contentType}\r\n\r\n`, "utf8");
  const mediaFooter = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const multipartBody = Buffer.concat([metadataPart, mediaHeader, input.buffer, mediaFooter]);

  const uploadUrl = new URL(DRIVE_UPLOAD_URL);
  uploadUrl.searchParams.set("uploadType", "multipart");
  uploadUrl.searchParams.set("supportsAllDrives", "true");
  uploadUrl.searchParams.set("fields", "id,webViewLink");

  const uploadResponse = await fetch(uploadUrl.toString(), {
    method: "POST",
    signal: AbortSignal.timeout(DRIVE_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!uploadResponse.ok) {
    throw new Error(`Google Drive multipart upload failed with HTTP ${uploadResponse.status}`);
  }

  const created = driveFileSchema.parse(await uploadResponse.json());
  return {
    fileId: created.id,
    webViewLink: created.webViewLink ?? null,
  };
}
