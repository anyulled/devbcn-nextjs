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
    cy.contains("button", "Print Badge").should("exist");
  });
});
