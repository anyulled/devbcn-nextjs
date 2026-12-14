import { Children, isValidElement, type ReactNode } from "react";

function renderMedia(type: string, content: string, alt?: string, src?: string, title?: string): string {
  if (type === "img" && alt && src) return `![${alt}](${src})`;
  if (type === "iframe" && title && src) return `[${title}](${src})`;
  return content;
}

function renderElement(type: string, content: string, href?: string, alt?: string, src?: string, title?: string): string {
  if (/^h[1-6]$/.test(type)) return `\n\n${"#".repeat(Number(type[1]))} ${content.trim()}\n\n`;
  if (type === "p") return `\n\n${content.trim()}\n\n`;
  if (type === "li") return `\n- ${content.trim()}`;
  if (type === "ul") return `\n${content}\n\n`;
  if (type === "strong") return `**${content}**`;
  if (type === "code") return ["`", content, "`"].join("");
  if (type === "a" && href) return `[${content}](${href})`;
  return renderMedia(type, content, alt, src, title);
}

export function renderMarkdown(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(renderMarkdown).join("");
  if (!isValidElement<{ children?: ReactNode; href?: string; alt?: string; src?: string; title?: string }>(node)) return "";
  const content = Children.toArray(node.props.children).map(renderMarkdown).join("");
  if (typeof node.type === "string") return renderElement(node.type, content, node.props.href, node.props.alt, node.props.src, node.props.title);
  return node.props.href && content ? `[${content}](${node.props.href})` : content;
}
