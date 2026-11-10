"use client";

import { FormEvent, useState } from "react";

type TrackingResult = {
  trackingNumber: string;
  status: string;
  updatedAt: string | null;
  events: Array<{ status: string; location: string | null; message: string | null; createdAt: string | null }>;
};

export default function TrackingLookup() {
  const [trackingNumber, setTrackingNumber] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = trackingNumber.trim().toUpperCase();
    setResult(null);
    setMessage("");
    if (!/^HPL[0-9]{10}$/.test(normalized)) {
      setMessage("Vérifiez le numéro : HPL suivi de 10 chiffres.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/v1/tracking/" + encodeURIComponent(normalized), {
        cache: "no-store",
      });
      const payload = (await response.json()) as TrackingResult;
      if (!response.ok) {
        setMessage(response.status === 404
          ? "Aucun suivi ne correspond à ce numéro."
          : "Le suivi est temporairement indisponible. Réessayez.");
        return;
      }
      setResult(payload);
      setMessage("Suivi trouvé.");
    } catch {
      setMessage("Le suivi est temporairement indisponible. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tracking-panel">
      <div className="tracking-panel-heading">
        <span className="tracking-panel-icon" aria-hidden="true">◎</span>
        <div><strong>Consulter un suivi</strong><span>Le numéro figure dans votre e-mail ou reçu.</span></div>
      </div>
      <form className="tracking-form" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="tracking-number">Numéro de suivi HAIPAC</label>
        <input
          id="tracking-number"
          autoComplete="off"
          maxLength={13}
          placeholder="Ex. HPL0000000000"
          value={trackingNumber}
          onChange={(event) => setTrackingNumber(event.target.value)}
          aria-describedby="tracking-help tracking-message"
        />
        <button className="button button-primary" type="submit" disabled={loading}>
          {loading ? "Recherche…" : "Rechercher"}
        </button>
      </form>
      <p id="tracking-help" className="tracking-help">
        Seul le statut public est affiché ici. Vos coordonnées restent privées.
      </p>
      <p id="tracking-message" className={"tracking-message" + (result ? " is-success" : "")} role="status" aria-live="polite">
        {message}
      </p>
      {result ? <div className="tracking-result-block"><div className="tracking-result"><span aria-hidden="true">●</span><strong>{result.status}</strong></div><ol className="public-tracking-events">{result.events.map((event, index) => <li key={`${event.createdAt ?? "event"}-${index}`}><span className="event-marker" aria-hidden="true" /><div><strong>{event.status}</strong>{event.location ? <small>{event.location}</small> : null}{event.message ? <p>{event.message}</p> : null}{event.createdAt ? <time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString("fr-HT")}</time> : null}</div></li>)}</ol>{!result.events.length && result.updatedAt ? <p className="tracking-help">Dernière mise à jour : {new Date(result.updatedAt).toLocaleString("fr-HT")}</p> : null}</div> : null}
    </div>
  );
}
