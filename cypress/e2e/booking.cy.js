describe("Campus Sports Booking — End-to-End Automated UI Test", () => {
  it("logs in, books an available slot, and verifies it in My Reservations", () => {
    // 1. Visit login page
    cy.visit("http://localhost:5173/login");

    // 2. Fill credentials and submit
    cy.get("#campus-email").type("bogdanrus@student.ro");
    cy.get("#campus-password").type("Rezervare");
    cy.get(".cs-login-submit").click();

    // 3. Confirm redirect to Facilities catalog
    cy.url().should("eq", "http://localhost:5173/");
    cy.contains("h2.cs-facility-title", "Teren sintetic").should("be.visible");

    // 4. Click the booking link/button inside ONLY the "Teren sintetic" card
    cy.contains("h2.cs-facility-title", "Teren sintetic")
      .closest("article, .cs-facility-card")
      .find('a[href*="/rezerva/"], button')
      .first()
      .click();

    // Confirm we landed on the facility booking page (/rezerva/:id)
    cy.url().should("include", "/rezerva/");

    // 5. Switch to tomorrow's date via the ?date= query param and pick the first "Liber" slot
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, "0");
    const dd = String(tomorrow.getDate()).padStart(2, "0");
    const tomorrowStr = `${yyyy}-${mm}-${dd}`;

    cy.location("pathname").then((pathname) => {
      cy.visit(`http://localhost:5173${pathname}?date=${tomorrowStr}`);
    });

    cy.contains("Liber").first().click();

    // 6. Confirm reservation and verify confirmation screen
    cy.contains("Confirmă rezervarea").click();
    cy.url().should("include", "/confirmare");

    // 7. Navigate to My Reservations and verify the booking is listed
    cy.contains("Rezervările mele").click();
    cy.url().should("include", "/rezervari");
    cy.contains("Teren sintetic").should("be.visible");
  });
});