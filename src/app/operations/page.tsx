"use client";

import Link from "next/link";
import { onAuthStateChanged, type User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import { getFirebaseClient, isFirebaseClientConfigured } from "@/lib/firebase/client";

type Shipment = {
  trackingNumber: string; status: string; recipientName: string; recipientPhone: string;
  destinationName: string; destinationDepartmentCode: string; locality: string; addressLine: string; directions: string; createdAt: string | null;
};

const labels: Record<string, string> = {
  registered: "Enregistré", received: "Reçu", in_transit: "En transit",
  out_for_delivery: "En cours de livraison", delivered: "Livré", exception: "Incident", returned: "Retourné", cancelled: "Annulé",
};

async function api(user: User, path: string, init: RequestInit = {}) {
  const token = await user.getIdToken();
  const response = await fetch(path, { ...init, cache: "no-store", headers: {
    Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers,
  } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(result.error ?? "REQUEST_FAILED"));
  return result;
}

export default function OperationsPage() {
  const firebaseConfigured = isFirebaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [filter, setFilter] = useState("open");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [codes, setCodes] = useState<Record<string, string>>({});

  const load = useCallback(async (current: User, status = filter) => {
    setError("");
    try {
      const statusParam = status === "open" ? "" : `?status=${encodeURIComponent(status)}`;
      const result = await api(current, `/api/v1/operations/shipments${statusParam}`);
      setShipments(result.shipments as Shipment[]);
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "OPERATIONS_REQUIRED" ? "Votre compte n’a pas encore le rôle Opérations." : "Impossible de charger les colis.");
    }
  }, [filter]);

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
  }, [firebaseConfigured, load]);

  async function changeStatus(shipment: Shipment, nextStatus: string) {
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await api(user, `/api/v1/operations/shipments/${shipment.trackingNumber}`, {
        method: "PATCH", body: JSON.stringify({ expectedStatus: shipment.status, status: nextStatus }),
      });
      setMessage(nextStatus === "out_for_delivery" ? "Colis prêt à livrer. Le code de remise est ajouté à la file d’envoi par e-mail." : "Statut mis à jour.");
      await load(user);
    } catch { setError("Mise à jour refusée. Vérifiez le statut courant et la configuration des notifications."); }
    finally { setBusy(false); }
  }

  async function confirmDelivery(shipment: Shipment) {
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await api(user, `/api/v1/operations/shipments/${shipment.trackingNumber}/deliver`, {
        method: "POST", body: JSON.stringify({ code: codes[shipment.trackingNumber] ?? "" }),
      });
      setMessage("Remise confirmée."); setCodes({ ...codes, [shipment.trackingNumber]: "" }); await load(user);
    } catch { setError("Code invalide, expiré ou colis non prêt à la livraison."); }
    finally { setBusy(false); }
  }

  const statuses = ["registered", "received", "in_transit", "out_for_delivery", "exception", "returned", "cancelled"];

  return <main className="account-page"><header className="account-header"><Link className="brand" href="/"><span className="brand-mark">H</span><span className="brand-copy"><strong>HAIPAC</strong><span>LOGISTICS</span></span></Link><Link className="button button-outline" href="/admin">Administration →</Link></header><div className="account-container admin-container"><Link className="auth-back" href="/">← Retour au site</Link><span className="section-kicker">CONSOLE LOGISTIQUE</span><h1>Suivi des opérations.</h1><p className="admin-intro">Chaque changement est daté et attribué à l’opérateur connecté.</p>{!firebaseConfigured ? <p className="account-notice is-error" role="alert">Firebase n’est pas configuré.</p> : null}{error ? <p className="account-notice is-error" role="alert">{error}</p> : null}{message ? <p className="account-notice is-success" role="status">{message}</p> : null}<div className="operations-toolbar"><label>Filtrer par statut<select value={filter} onChange={(event) => { setFilter(event.target.value); if (user) void load(user, event.target.value); }}><option value="open">Tous les colis en cours</option>{statuses.map((status) => <option key={status} value={status}>{labels[status]}</option>)}</select></label><button className="button button-outline" onClick={() => user && void load(user)}>Actualiser</button></div><div className="operations-list">{shipments.map((shipment) => <article className="operation-card" key={shipment.trackingNumber}><div className="operation-card-top"><div><strong>{shipment.trackingNumber}</strong><span>{shipment.createdAt ? new Date(shipment.createdAt).toLocaleString("fr-HT") : ""}</span></div><span className="shipment-status">{labels[shipment.status] ?? shipment.status}</span></div><div className="operation-address"><strong>{shipment.recipientName}</strong><span>{shipment.recipientPhone}</span><span>{shipment.destinationName} · {shipment.destinationDepartmentCode}</span><span>{shipment.locality} — {shipment.addressLine}</span>{shipment.directions ? <span>{shipment.directions}</span> : null}</div>{shipment.status === "out_for_delivery" ? <div className="delivery-confirm"><label>Code de remise<input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={codes[shipment.trackingNumber] ?? ""} onChange={(event) => setCodes({ ...codes, [shipment.trackingNumber]: event.target.value.replace(/\D/g, "") })} /></label><button className="button button-primary" onClick={() => void confirmDelivery(shipment)} disabled={busy}>Confirmer la remise</button><button className="button button-outline" onClick={() => void changeStatus(shipment, "exception")} disabled={busy}>Signaler un incident</button></div> : <div className="operation-actions"><label>Prochain statut<select id={`next-${shipment.trackingNumber}`} defaultValue=""><option value="" disabled>Choisir une action</option>{statuses.filter((status) => status !== shipment.status).map((status) => <option key={status} value={status}>{labels[status]}</option>)}</select></label><button className="button button-primary" disabled={busy} onClick={(event) => { const select = event.currentTarget.parentElement?.querySelector("select"); if (select?.value) void changeStatus(shipment, select.value); }}>Mettre à jour</button></div>}</article>)}{!shipments.length ? <div className="account-empty">Aucun colis dans cette vue.</div> : null}</div></div></main>;
}
