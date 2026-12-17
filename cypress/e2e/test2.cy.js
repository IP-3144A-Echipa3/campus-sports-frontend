describe("Campus Sports Booking — Authentication, Registration & Admin Suite", () => {
  const validUsers = [
    { email: "bogdanrus@student.ro", password: "Rezervare" },
    { email: "ianis@student.ro", password: "Rezervare" },
    { email: "admin@campus.ro", password: "Suntadmin" },
  ];

  const invalidLogins = [
    {
      label: "valid email with wrong password",
      email: "ianis@student.ro",
      password: "WrongPassword123",
    },
    {
      label: "non-existent email address",
      email: "nonexistent.user@student.ro",
      password: "Rezervare",
    },
  ];

  beforeEach(() => {
    cy.clearLocalStorage();
    cy.visit("http://localhost:5173/login");
  });

  // 1. Data-driven valid logins (Students + Admin)
  validUsers.forEach(({ email, password }) => {
    it(`logs in successfully with valid credentials (${email})`, () => {
      cy.get("#campus-email").type(email);
      cy.get("#campus-password").type(password);
      cy.get(".cs-login-submit").click();

      cy.url().should("eq", "http://localhost:5173/");
      cy.contains("h2.cs-facility-title", "Teren sintetic").should("be.visible");
    });
  });

  // 2. Negative login scenarios
  invalidLogins.forEach(({ label, email, password }) => {
    it(`rejects login for ${label}`, () => {
      cy.get("#campus-email").type(email);
      cy.get("#campus-password").type(password);
      cy.get(".cs-login-submit").click();

      // Must stay on /login and show the Romanian error banner
      cy.url().should("include", "/login");
      cy.get(".cs-form-error")
        .should("be.visible")
        .and("contain", "Email sau parolă incorectă.");
    });
  });

  // 3. New user registration + duplicate email rejection
  it("registers a brand-new student account and blocks duplicate registration", () => {
    const uniqueEmail = `test.cypress.${Date.now()}@student.ro`;

    // Switch to Sign Up mode
    cy.contains("Creează un cont").click();

    // Fill all registration fields
    cy.get("#campus-name").type("Test Student Cypress");
    cy.get("#campus-email").type(uniqueEmail);
    cy.get("#campus-phone").type("0740123456");
    cy.get("#campus-role").select("Student");
    cy.get("#campus-password").type("ParolaTest123");

    cy.get(".cs-login-submit").click();

    // Confirm auto-login and redirect to catalog
    cy.url().should("eq", "http://localhost:5173/");
    cy.contains("h2.cs-facility-title", "Teren sintetic").should("be.visible");

    // Sign out and verify the newly created account can log back in
    cy.clearLocalStorage();
    cy.visit("http://localhost:5173/login");

    cy.get("#campus-email").type(uniqueEmail);
    cy.get("#campus-password").type("ParolaTest123");
    cy.get(".cs-login-submit").click();
    cy.url().should("eq", "http://localhost:5173/");

    // Attempt to register again with the same email -> must fail with 400
    cy.clearLocalStorage();
    cy.visit("http://localhost:5173/login");
    cy.contains("Creează un cont").click();

    cy.get("#campus-name").type("Duplicate Student");
    cy.get("#campus-email").type(uniqueEmail);
    cy.get("#campus-phone").type("0740999888");
    cy.get("#campus-role").select("Student");
    cy.get("#campus-password").type("ParolaTest123");
    cy.get(".cs-login-submit").click();

    cy.url().should("include", "/login");
    cy.get(".cs-form-error")
      .should("be.visible")
      .and("contain", "Acest email este deja înregistrat.");
  });

// 4. Admin login and creation of a new sports facility ("Teren Handbal")
  it('logs in as Admin and creates a new field "Teren Handbal"', () => {
    cy.get("#campus-email").type("admin@campus.ro");
    cy.get("#campus-password").type("Suntadmin");
    cy.get(".cs-login-submit").click();

    cy.url().should("eq", "http://localhost:5173/");

    // Navigate to the Add Facility page (/adauga-teren)
    cy.visit("http://localhost:5173/adauga-teren");
    cy.url().should("include", "/adauga-teren");

    // Intercept the POST /api/terenuri call to assert 201 Created
    cy.intercept("POST", "**/api/terenuri").as("createTeren");

    cy.get("form").within(() => {
      cy.get('input[type="text"], input:not([type])').eq(0).clear().type("Teren Handbal");
      cy.get("#teren-sport").clear().type("Handbal");
      cy.get("#teren-tarif").clear().type("50");
      cy.get("#teren-deschidere").clear().type("08:00");
      cy.get("#teren-inchidere").clear().type("22:00");

      cy.get('button[type="submit"]').click();
    });

    // Verify backend created the facility
    cy.wait("@createTeren").its("response.statusCode").should("be.oneOf", [200, 201]);

    // Verify "Teren Handbal" is visible in the Facilities catalog
    cy.visit("http://localhost:5173/");
    cy.contains("h2.cs-facility-title", "Teren Handbal").should("be.visible");
  });
});