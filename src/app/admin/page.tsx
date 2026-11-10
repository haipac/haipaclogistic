"use client";

import Link from "next/link";
import { onAuthStateChanged, type User } from "firebase/auth";
import { FormEvent, useEffect, useState } from "react";
import { getFirebaseClient, isFirebaseClientConfigured } from "@/lib/firebase/client";
import { getCommuneCode, getDepartmentCode } from "@/lib/logistics/commune-code";

type Overview = {
  activeRateVersion: string | null;
  originCommuneCode: string | null;
  activeCommuneCount: number;
  openShipmentCount: number;
  pendingEmailCount: number;
  productionReady: boolean;
  environment: Record<string, boolean>;
};

type Commune = { code: string; name: string; departmentCode: string; departmentName: string; active: boolean };

async function callApi(user: User, path: string, init: RequestInit = {}) {
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(data.error ?? "REQUEST_FAILED"));
  return data;
}

const environmentLabels: Record<string, string> = {
  firebaseAdminIdentity: "Identité Firebase Admin / OIDC",
  smartCutSignature: "Signature Smart Cut → HAIPAC",
  secureClaimEmail: "Chiffrement des liens de réclamation",
  deliveryCodeSecret: "Secret des codes de remise",
  trackingRateLimit: "Protection du suivi public",
  emailProvider: "E-mail transactionnel",
  cronSecret: "Traitement sécurisé de la file e-mail",
  legalContentApproved: "Contenus juridiques validés",
  operationsReady: "Procédures opérationnelles validées",
  publicUrlConfigured: "URL publique HTTPS configurée",
};

const emptyRateDraft = {
  version: "",
  status: "draft",
  currency: "HTG",
  tierBasis: "rounded_billable_kg",
  volumetricDivisor: 6000,
  minimumBillableKg: 1,
  maxAutoQuoteKg: 100,
  zones: { local: [], regional: [], national: [] },
};

export default function AdminPage() {
  const firebaseConfigured = isFirebaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [rateDraft, setRateDraft] = useState(JSON.stringify(emptyRateDraft, null, 2));
  const [originCode, setOriginCode] = useState("");
  const [communeForm, setCommuneForm] = useState({ code: "", name: "", departmentCode: "", departmentName: "", active: true });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load(current: User) {
    setLoading(true); setError("");
    try {
      const [overviewData, communeData, rateData, originData] = await Promise.all([
        callApi(current, "/api/v1/admin/overview"),
        callApi(current, "/api/v1/admin/communes"),
        callApi(current, "/api/v1/admin/rate-cards"),
        callApi(current, "/api/v1/admin/dispatch-origin"),
      ]);
      setOverview(overviewData as Overview);
      setCommunes(communeData.communes as Commune[]);
      setOriginCode(String(originData.originCommuneCode ?? ""));
      if (!overviewData.activeRateVersion) {
        setRateDraft(JSON.stringify(emptyRateDraft, null, 2));
      } else {
        const active = rateData.rateCards.find((card: Record<string, unknown>) => card.id === overviewData.activeRateVersion);
        if (active) setRateDraft(JSON.stringify({
          version: active.id, status: "draft", currency: active.currency,
          tierBasis: active.tierBasis, volumetricDivisor: active.volumetricDivisor,
          minimumBillableKg: active.minimumBillableKg, maxAutoQuoteKg: active.maxAutoQuoteKg,
          zones: active.zones,
        }, null, 2));
      }
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(code === "ADMIN_REQUIRED" || code === "AUTH_REQUIRED" || code === "AUTH_INVALID"
        ? "Accès réservé à l’administrateur HAIPAC. Connectez le compte propriétaire et attribuez son rôle initial."
        : "Le panneau d’administration est temporairement indisponible.");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    if (!firebaseConfigured) return;
    let unsubscribe = () => {};
    try {
      const { auth } = getFirebaseClient();
      unsubscribe = onAuthStateChanged(auth, (current) => {
        setUser(current);
        if (current) void load(current);
        else window.location.replace("/connexion");
      });
    } catch { window.location.replace("/connexion?configuration=indisponible"); }
    return () => unsubscribe();
  }, [firebaseConfigured]);

  async function saveCommune(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const code = getCommuneCode(communeForm.departmentName, communeForm.name);
      const departmentCode = getDepartmentCode(communeForm.departmentName);
      if (!code || !departmentCode) throw new Error("COMMUNE_NAME_OR_DEPARTMENT_INVALID");
      await callApi(user, `/api/v1/admin/communes/${encodeURIComponent(code)}`, {
        method: "PUT", body: JSON.stringify({ name: communeForm.name, departmentCode, departmentName: communeForm.departmentName, active: communeForm.active }),
      });
      setMessage("Commune enregistrée."); setCommuneForm({ code: "", name: "", departmentCode: "", departmentName: "", active: true }); await load(user);
    } catch { setError("Impossible d’enregistrer la commune. Vérifiez les champs et l’accès Firebase."); }
    finally { setBusy(false); }
  }

  async function saveOrigin() {
    if (!user) return;
    setBusy(true); setMessage(""); setError("");
    try {
      await callApi(user, "/api/v1/admin/dispatch-origin", { method: "PUT", body: JSON.stringify({ communeCode: originCode }) });
      setMessage("Point d’origine enregistré."); await load(user);
    } catch { setError("L’origine doit correspondre à une commune active."); }
    finally { setBusy(false); }
  }

  async function saveRateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const card = JSON.parse(rateDraft) as { version: string };
      if (!card.version) throw new Error("VERSION_REQUIRED");
      await callApi(user, `/api/v1/admin/rate-cards/${encodeURIComponent(card.version)}`, { method: "PUT", body: rateDraft });
      setMessage("Barème enregistré en brouillon. Il ne sera pas utilisé avant son activation."); await load(user);
    } catch { setError("Barème invalide, incomplet ou impossible à enregistrer."); }
    finally { setBusy(false); }
  }

  async function activateRateDraft() {
    if (!user) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const card = JSON.parse(rateDraft) as { version: string };
      await callApi(user, `/api/v1/admin/rate-cards/${encodeURIComponent(card.version)}/activate`, { method: "POST" });
      setMessage("Nouveau barème activé."); await load(user);
    } catch { setError("Activation refusée : créez d’abord un brouillon complet, sans trou dans les tranches de chaque zone."); }
    finally { setBusy(false); }
  }

  return (
    <main className="account-page">
      <header className="account-header"><Link className="brand" href="/"><span className="brand-mark">H</span><span className="brand-copy"><strong>HAIPAC</strong><span>LOGISTICS</span></span></Link><Link className="button button-outline" href="/operations">Opérations →</Link></header>
      <div className="account-container admin-container">
        <Link className="auth-back" href="/">← Retour au site</Link>
        <span className="section-kicker">ADMINISTRATION</span><h1>Configuration HAIPAC.</h1>
        <p className="admin-intro">Tarifs et couverture ne s’appliquent qu’après validation explicite. Chaque changement administratif est journalisé.</p>
        {loading ? <p className="account-notice">Chargement…</p> : null}
        {!firebaseConfigured ? <p className="account-notice is-error" role="alert">Firebase n’est pas configuré pour cet environnement.</p> : null}
        {error ? <p className="account-notice is-error" role="alert">{error}</p> : null}
        {message ? <p className="account-notice is-success" role="status">{message}</p> : null}
        {overview ? <>
          <section className="admin-readiness"><div className="admin-readiness-top"><div><span className="section-kicker">ÉTAT DE MISE EN SERVICE</span><h2>{overview.productionReady ? "Prêt pour la production" : "Configuration incomplète"}</h2></div><span className={overview.productionReady ? "readiness-pill is-ready" : "readiness-pill"}>{overview.productionReady ? "PRÊT" : "BLOQUÉ"}</span></div>
            <div className="readiness-grid"><div><strong>{overview.activeRateVersion ?? "Aucun"}</strong><span>Barème actif</span></div><div><strong>{overview.activeCommuneCount}</strong><span>Communes actives</span></div><div><strong>{overview.openShipmentCount}</strong><span>Colis en cours</span></div><div><strong>{overview.pendingEmailCount}</strong><span>E-mails en attente</span></div></div>
            <ul className="readiness-list">{Object.entries(overview.environment).map(([key, ready]) => <li key={key}><span className={ready ? "readiness-check is-ready" : "readiness-check"}>{ready ? "✓" : "!"}</span>{environmentLabels[key] ?? key}<strong>{ready ? "Configuré" : "À configurer"}</strong></li>)}</ul>
          </section>
          <section className="account-section"><div className="account-section-heading"><div><span className="section-kicker">ZONE D’EXPÉDITION</span><h2>Point d’origine</h2></div></div><p className="admin-help">La zone et le tarif sont calculés depuis cette commune définie par les opérations.</p><div className="admin-inline"><label>Code commune d’origine<input value={originCode} onChange={(event) => setOriginCode(event.target.value.toUpperCase())} maxLength={40} placeholder="Code commune" /></label><button className="button button-primary" onClick={saveOrigin} disabled={busy}>Enregistrer l’origine</button></div></section>
          <section className="account-section"><div className="account-section-heading"><div><span className="section-kicker">COUVERTURE</span><h2>Communes desservies</h2></div></div><p className="admin-help">Seules les communes actives peuvent recevoir un devis. Les codes doivent correspondre aux données validées par l’équipe logistique.</p>
            <div className="admin-commune-list">{communes.map((commune) => <div className="admin-commune" key={commune.code}><div><strong>{commune.name} <small>({commune.code})</small></strong><span>{commune.departmentName} · {commune.departmentCode}</span></div><span className={commune.active ? "readiness-pill is-ready" : "readiness-pill"}>{commune.active ? "Active" : "Inactive"}</span></div>)}</div>
            <details className="address-details"><summary>Ajouter ou modifier une commune</summary><form className="admin-form" onSubmit={saveCommune}><label>Code HAIPAC généré<input value={getCommuneCode(communeForm.departmentName, communeForm.name)} readOnly placeholder="Département + commune" /></label><label>Nom de commune<input required maxLength={100} value={communeForm.name} onChange={(event) => setCommuneForm({ ...communeForm, name: event.target.value })} /></label><label>Code département généré<input value={getDepartmentCode(communeForm.departmentName)} readOnly placeholder="Choisir le département" /></label><label>Nom du département<input required maxLength={100} value={communeForm.departmentName} onChange={(event) => setCommuneForm({ ...communeForm, departmentName: event.target.value })} /></label><label className="checkbox-label"><input type="checkbox" checked={communeForm.active} onChange={(event) => setCommuneForm({ ...communeForm, active: event.target.checked })} />Active pour les devis</label><button className="button button-primary" disabled={busy}>Enregistrer la commune</button></form></details>
          </section>
          <section className="account-section"><div className="account-section-heading"><div><span className="section-kicker">TARIFICATION</span><h2>Barème HTG versionné</h2></div></div><p className="admin-help">Le devis utilise l’arrondi supérieur confirmé et sélectionne ensuite la tranche. Aucun montant n’est prérempli. Un brouillon ne touche pas au barème actif.</p>
            <form className="rate-form" onSubmit={saveRateDraft}><label>Barème JSON — saisissez les tarifs validés par zone<textarea spellCheck={false} rows={20} value={rateDraft} onChange={(event) => setRateDraft(event.target.value)} /></label><div className="admin-actions"><button className="button button-outline" type="submit" disabled={busy}>Enregistrer comme brouillon</button><button className="button button-primary" type="button" disabled={busy || !overview.activeRateVersion && !rateDraft.includes('"version"')} onClick={activateRateDraft}>Activer ce barème</button></div></form>
          </section>
        </> : null}
      </div>
    </main>
  );
}
