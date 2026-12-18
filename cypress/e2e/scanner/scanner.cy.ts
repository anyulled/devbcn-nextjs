describe("DevBcn Scanner Flow", () => {
  it("redirects unauthenticated /scanner to /scanner/login", () => {
    cy.clearCookies();
    cy.visit("/scanner");
    cy.url().should("include", "/scanner/login");
    cy.contains("DevBcn Volunteer PIN").should("be.visible");
  });

  it("rejects an invalid PIN, accepts a valid PIN, and simulates a QR check-in", () => {
    cy.clearCookies();
    cy.visit("/scanner/login");

    ["9", "9", "9", "9"].forEach((digit) => {
      cy.get(`button[aria-label="Digit ${digit}"]`).click();
    });
    cy.get('[data-testid="pin-error"]').should("be.visible");

    ["2", "0", "2", "6"].forEach((digit) => {
      cy.get(`button[aria-label="Digit ${digit}"]`).click();
    });

    cy.url().should("match", /\/scanner$/);
    cy.window().then((win) => {
      expect(win.localStorage.getItem("devbcn_scanner_unlocked")).to.equal("true");
    });

    cy.visit("/scanner/login");
    cy.url().should("match", /\/scanner$/);
    cy.contains("button", "Start Camera").should("be.visible");
    cy.get('[aria-label="Manual QR payload"]').should("not.exist");

    cy.window().then((win) => {
      win.dispatchEvent(
        new CustomEvent("devbcn:simulate-qr-scan", {
          detail: { code: "devbcn-101-ready/valid-hmac-101" },
        })
      );
    });

    cy.get('[data-testid="ticket-result-card"]').should("be.visible");
    cy.contains("Ada Lovelace").should("be.visible");
    cy.contains("button", "Confirm Check-In").click();
    cy.get('[data-testid="ticket-status-badge"]').should("contain.text", "Checked in");
    cy.window().then((win) => {
      cy.stub(win, "print").as("systemPrint");
    });
    cy.contains("button", /^Print Badge$/)
      .should("have.class", "scanner-btn--primary")
      .click();
    cy.get("@systemPrint").should("have.been.calledOnce");
    cy.get("body.scanner-badge-printing > canvas.scanner-badge-print-sheet--50x100").should("have.attr", "width", "400");
    cy.window().then((win) => {
      win.dispatchEvent(new Event("afterprint"));
    });
    cy.get("body").should("not.have.class", "scanner-badge-printing");
    cy.contains("button", "Download Badge").should("be.enabled").click();
    cy.readFile("cypress/downloads/devbcn-badge.png", null).should((badge) => {
      expect(badge.subarray(0, 8).toString("hex")).to.equal("89504e470d0a1a0a");
    });
  });

  it("offers system printing first on a checked-in attendee even when the direct printer is disconnected", () => {
    cy.request("POST", "/api/scanner/auth", { pin: "2026" });
    cy.visit("/scanner/attendees");
    cy.window().then((win) => {
      cy.stub(win, "print").as("systemPrint");
    });
    cy.get("#attendee-search-input").type("Linus");
    cy.get('[data-testid="attendee-row-devbcn-103-checked"]').within(() => {
      cy.contains("button", "Download Badge").should("have.class", "scanner-btn--secondary");
      cy.contains("button", /^Print Badge$/)
        .should("have.class", "scanner-btn--primary")
        .click();
    });
    cy.get("@systemPrint").should("have.been.calledOnce");
  });

  it("explains how to reconnect when the printer's Bluetooth Classic entry is selected", () => {
    cy.request("POST", "/api/scanner/auth", { pin: "2026" });
    cy.visit("/scanner/attendees", {
      onBeforeLoad(win) {
        win.sessionStorage.setItem("devbcn_scanner_printer_transport", "serial");
        const device = {
          name: "ITPP130B-65A5",
          gatt: { connect: () => Promise.reject(new win.DOMException("Unsupported device.", "NetworkError")) },
        };
        Object.defineProperty(win.navigator, "bluetooth", {
          configurable: true,
          value: { requestDevice: () => Promise.resolve(device) },
        });
      },
    });
    cy.get('[data-testid="printer-transport-select"]').should("have.value", "bluetooth").find("option").should("have.length", 2);
    cy.contains("On a Mac, choose the printer entry ending in -LE.").should("be.visible");
    cy.contains("button", "Connect Printer").click();
    cy.get('[role="alert"]').should("contain.text", "Choose ITPP130B-65A5-LE in the Bluetooth picker.");
  });

  it("sends one complete badge over Bluetooth when print is clicked twice", () => {
    const chunks: Uint8Array[] = [];
    cy.request("POST", "/api/scanner/auth", { pin: "2026" });
    cy.visit("/scanner/attendees", {
      onBeforeLoad(win) {
        const characteristic = {
          uuid: "49535343-8841-43f4-a8d4-ecbe34729bb3",
          properties: { write: true, writeWithoutResponse: true },
          writeValueWithResponse: async (bytes: Uint8Array) => {
            chunks.push(bytes.slice());
            await new Promise<void>((resolve) => win.setTimeout(resolve, 2));
          },
        };
        const server = {
          connected: true,
          connect: () => Promise.resolve(server),
          getPrimaryServices: () => Promise.resolve([{ getCharacteristics: () => Promise.resolve([characteristic]) }]),
          disconnect: () => {},
        };
        const device = Object.assign(new win.EventTarget(), { name: "ITPP130B-65A5-LE", gatt: server });
        Object.defineProperty(win.navigator, "bluetooth", {
          configurable: true,
          value: { requestDevice: () => Promise.resolve(device) },
        });
      },
    });
    cy.contains("button", "Connect Printer").click();
    cy.get('[data-testid="printer-status-pill"]').should("have.text", "Connected");
    cy.get("#attendee-search-input").type("Linus");
    cy.contains("button", /^Print Badge$/).then(([button]) => {
      button?.click();
      button?.click();
    });
    cy.contains("button", "Printing badge...").should("be.disabled");
    cy.contains("button", /^Print Badge$/, { timeout: 15_000 }).should("be.enabled");
    cy.then(() => {
      const job = Cypress.Buffer.concat(chunks);
      expect(job.byteLength).to.be.lessThan(102 * 1216);
      expect(job.toString("latin1").match(/PRINT 1,1/g)).to.have.length(1);
      expect(job.subarray(-11).toString()).to.equal("PRINT 1,1\r\n");
      cy.writeFile("cypress/downloads/devbcn-bluetooth-badge.tspl", job.toString("base64"), "base64");
    });
  });
});
