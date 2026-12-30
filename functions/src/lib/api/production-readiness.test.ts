import assert from "node:assert/strict";
import test from "node:test";
import { hasPublishedProductionReadinessDocuments, isAllowedBetaQuoteEmail } from "./production-readiness";

const publishedAt = { toDate: () => new Date("2026-11-17T12:00:00.000Z") };
const documents = {
  conditions: { published: { title: "Conditions", body: "Texte final des conditions", version: 1, publishedAt } },
  privacy: { published: { title: "Confidentialité", body: "Texte final de confidentialité", version: 1, publishedAt } },
  retentionPolicy: {
    published: {
      title: "Conservation des données",
      body: "Politique validée de conservation des données. ".repeat(3),
      version: 1,
      publishedAt,
    },
  },
  operationsProcedures: {
    published: {
      title: "Procédures opérationnelles",
      body: "Procédures validées pour l’exploitation et la livraison. ".repeat(3),
      version: 1,
      publishedAt,
    },
  },
  paymentPolicy: {
    published: {
      title: "Paiements et remboursements",
      body: "Politique validée sur les paiements, confirmations et remboursements. ".repeat(2),
      version: 1,
      publishedAt,
    },
  },
};

test("production readiness requires legal, operational, and payment policies to be published", () => {
  assert.equal(hasPublishedProductionReadinessDocuments(documents), true);
  assert.equal(hasPublishedProductionReadinessDocuments({ ...documents, conditions: undefined }), false);
  assert.equal(hasPublishedProductionReadinessDocuments({ ...documents, privacy: undefined }), false);
  assert.equal(hasPublishedProductionReadinessDocuments({ ...documents, retentionPolicy: undefined }), false);
  assert.equal(hasPublishedProductionReadinessDocuments({ ...documents, operationsProcedures: undefined }), false);
  assert.equal(hasPublishedProductionReadinessDocuments({ ...documents, paymentPolicy: undefined }), false);
});

test("beta quote allowlist matches only the configured account email", () => {
  assert.equal(isAllowedBetaQuoteEmail("junioralfredt@gmail.com", "JUNIORALFREDT@gmail.com"), true);
  assert.equal(isAllowedBetaQuoteEmail("smartcutconnect509@gmail.com", "junioralfredt@gmail.com, smartcutconnect509@gmail.com"), true);
  assert.equal(isAllowedBetaQuoteEmail(" SMARTCUTCONNECT509@gmail.com ", "junioralfredt@gmail.com; smartcutconnect509@gmail.com"), true);
  assert.equal(isAllowedBetaQuoteEmail("other@example.com", "junioralfredt@gmail.com"), false);
  assert.equal(isAllowedBetaQuoteEmail("smartcutconnect509@gmail.com", "junioralfredt@gmail.com"), false);
  assert.equal(isAllowedBetaQuoteEmail("junioralfredt@gmail.com", ""), false);
  assert.equal(isAllowedBetaQuoteEmail(undefined, "junioralfredt@gmail.com"), false);
});
