"use client";

import Link from "next/link";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { FormEvent, useEffect, useState } from "react";
import { getFirebaseClient, isFirebaseClientConfigured } from "@/lib/firebase/client";

type AccountData = {
  account: { email: string; caseNumber: string | null; displayName: string; phone: string };
  shipments: Array<{ trackingNumber: string; status: string; createdAt: string | null }>;
  addresses: Array<{ id: string; label: string; addressLine: string; communeCode: string; department: string }>;
};

type ActiveCommune = { code: string; name: string; departmentName: string; departmentCode: string };

async function api(user: User, path: string, init: RequestInit = {}) {
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "REQUEST_FAILED");
  return data;
}

export default function AccountPage() {
  const firebaseConfigured = isFirebaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<AccountData | null>(null);
  const [communes, setCommunes] = useState<ActiveCommune[]>([]);
  const [department, setDepartment] = useState("");
  const [communesError, setCommunesError] = useState("");
  const [communesLoading, setCommunesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh(currentUser: User) {
    try {
      const accountData = await api(currentUser, "/api/v1/account");
      setData(accountData as AccountData);
    } catch {
      setError("Votre espace est temporairement indisponible. Réessayez dans un instant.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!firebaseConfigured) return;
    let unsubscribe = () => {};
    try {
      const { auth } = getFirebaseClient();
      unsubscribe = onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser);
        if (currentUser) void refresh(currentUser);
        else if (auth.currentUser === null) window.location.replace("/connexion");
      });
    } catch { window.location.replace("/connexion?configuration=indisponible"); }
    return () => unsubscribe();
  }, [firebaseConfigured]);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/communes", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(result.communes)) throw new Error("COMMUNES_UNAVAILABLE");
        if (active) setCommunes(result.communes as ActiveCommune[]);
      })
      .catch(() => { if (active) setCommunesError("La liste des communes desservies est momentanément indisponible."); })
      .finally(() => { if (active) setCommunesLoading(false); });
    return () => { active = false; };
  }, []);

  async function addAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = Object.fromEntries(form.entries());
    try {
      await api(user, "/api/v1/account/addresses", { method: "POST", body: JSON.stringify(payload) });
      formElement.reset();
      setDepartment("");
      setMessage("Adresse enregistrée.");
      await refresh(user);
    } catch {
      setError("Adresse invalide ou service temporairement indisponible.");
    } finally { setBusy(false); }
  }

  async function logout() {
    try {
      const { auth } = getFirebaseClient();
      await signOut(auth);
      window.location.replace("/");
    } catch { setError("Impossible de fermer la session pour le moment."); }
  }

  return (
    <main className="account-page">
      <header className="account-header"><Link className="brand" href="/"><span className="brand-mark">H</span><span className="brand-copy"><strong>HAIPAC</strong><span>LOGISTICS</span></span></Link><button className="button button-outline" onClick={logout}>Déconnexion</button></header>
      <div className="account-container">
        <Link className="auth-back" href="/">← Retour à l’accueil</Link>
        <div className="account-title"><div><span className="section-kicker">ESPACE CLIENT</span><h1>Bonjour{data?.account.displayName ? `, ${data.account.displayName}` : ""}.</h1><p>{data?.account.email ?? "Chargement de votre compte…"}</p></div><div className="case-card"><span>VOTRE CASE</span><strong>{data?.account.caseNumber ?? "—"}</strong></div></div>
        {loading ? <p className="account-notice">Chargement de votre espace…</p> : null}
        {!firebaseConfigured ? <p className="account-notice is-error" role="alert">La connexion n’est pas encore configurée pour cet environnement.</p> : null}
        {error ? <p className="account-notice is-error" role="alert">{error}</p> : null}
        {message ? <p className="account-notice is-success" role="status">{message}</p> : null}
        <section className="account-section"><div className="account-section-heading"><div><span className="section-kicker">VOS ENVOIS</span><h2>Suivi des colis</h2></div><Link className="text-link" href="/#suivi">Rechercher un colis →</Link></div>
          {data?.shipments.length ? <div className="account-list">{data.shipments.map((shipment) => <article className="account-list-item" key={shipment.trackingNumber}><div><strong>{shipment.trackingNumber}</strong><span>{shipment.createdAt ? new Date(shipment.createdAt).toLocaleDateString("fr-HT") : "Date à venir"}</span></div><span className="shipment-status">{shipment.status}</span></article>)}</div> : <p className="account-empty">Aucun colis n’est encore associé à votre compte. Un achat Smart Cut peut être rattaché à votre espace avec son lien sécurisé reçu par e-mail.</p>}
        </section>
        <section className="account-section"><div className="account-section-heading"><div><span className="section-kicker">DESTINATAIRES</span><h2>Mes adresses</h2></div></div>
          {data?.addresses.map((address) => {
            const commune = communes.find((item) => item.code === address.communeCode);
            return <article className="account-list-item" key={address.id}><div><strong>{address.label}</strong><span>{address.addressLine} · {commune?.name ?? address.communeCode}{address.department ? `, ${address.department}` : ""}</span></div></article>;
          })}
          <details className="address-details"><summary>Ajouter une adresse</summary><form className="auth-form address-form" onSubmit={addAddress}><label>Nom de l’adresse<input name="label" required maxLength={40} /></label><label>Nom du destinataire<input name="recipientName" required maxLength={100} autoComplete="name" /></label><label>Téléphone<input name="phone" required maxLength={32} autoComplete="tel" /></label><label>Département<select name="department" required value={department} disabled={communesLoading || !communes.length} onChange={(event) => setDepartment(event.target.value)}><option value="">{communesLoading ? "Chargement des communes…" : "Choisir un département"}</option>{[...new Set(communes.map((commune) => commune.departmentName))].sort((a, b) => a.localeCompare(b, "fr")).map((name) => <option key={name} value={name}>{name}</option>)}</select></label><label>Commune desservie<select name="communeCode" required disabled={!department || !communes.length}><option value="">{department ? "Choisir une commune" : "Choisir d’abord un département"}</option>{communes.filter((commune) => commune.departmentName === department).map((commune) => <option key={commune.code} value={commune.code}>{commune.name}</option>)}</select></label>{communesError ? <span className="account-notice is-error" role="alert">{communesError}</span> : null}{!communesLoading && !communes.length && !communesError ? <span className="account-notice" role="status">Aucune commune n’est encore activée pour recevoir des colis.</span> : null}<label>Quartier / localité<input name="locality" required maxLength={120} /></label><label>Adresse<input name="addressLine" required maxLength={240} autoComplete="street-address" /></label><label>Indications complémentaires<textarea name="directions" maxLength={500} rows={3} /></label><button className="button button-primary" type="submit" disabled={busy || communesLoading || !communes.length}>{busy ? "Enregistrement…" : "Enregistrer l’adresse"}</button></form></details>
        </section>
        <p className="account-footnote">Vos coordonnées sont privées. La recherche publique n’affiche que le statut du colis.</p>
      </div>
    </main>
  );
}
