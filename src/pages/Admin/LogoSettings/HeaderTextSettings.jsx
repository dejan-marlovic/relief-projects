import React, { useState } from "react";
import ActionButton from "../../../components/ActionButton/ActionButton";
import { BASE_URL } from "../../../config/api";
import { useBranding } from "../../../context/BrandingContext";
import { useUnsavedChange } from "../../../context/UnsavedChangesContext";
import { DEFAULT_TITLE, DEFAULT_SUBTITLE } from "../../../utils/brandingText";
import styles from "./LogoSettings.module.scss";

export default function HeaderTextSettings({ authFetch }) {
  const { applicationTitle = DEFAULT_TITLE, applicationSubtitle = DEFAULT_SUBTITLE,
    brandingLoading, applyHeaderText } = useBranding();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { title, subtitle } = draft ?? { title: applicationTitle, subtitle: applicationSubtitle };
  const changed = title !== applicationTitle || subtitle !== applicationSubtitle;
  const disabled = saving || brandingLoading;
  useUnsavedChange("application-header", changed);

  function update(next) {
    setDraft(next);
    setError("");
    setMessage("");
  }

  async function save(event) {
    event.preventDefault();
    if (disabled || !changed || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const response = await authFetch(`${BASE_URL}/api/branding/header`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationTitle: title.trim(), applicationSubtitle: subtitle.trim() }),
      });
      if (!response.ok) throw new Error();
      const saved = await response.json();
      applyHeaderText(saved);
      setDraft(null);
      setMessage("Application header saved.");
    } catch {
      setError("Could not save the header. Your edits are still here. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={styles.assetSection} onSubmit={save}>
      <div className={styles.assetSectionHeader}>
        <div>
          <h3 className={styles.assetSectionTitle}>Application header</h3>
          <p className={styles.assetSectionSubtitle}>
            The title also appears in the browser tab. Both settings are public and apply to everyone.
          </p>
        </div>
      </div>
      <div className={styles.settingsGrid}>
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>Preview</h4>
          <div className={styles.headerPreview}>
            <strong>{title.trim()}</strong>
            {subtitle.trim() && <div>{subtitle.trim()}</div>}
          </div>
        </div>
        <div className={styles.headerFields}>
          <label>Application title
            <input type="text" required maxLength={80} disabled={disabled} value={title}
              onChange={event => update({ title: event.target.value, subtitle })} />
          </label>
          {!title.trim() && <span role="alert">Enter an application title.</span>}
          <label>Application subtitle
            <input type="text" maxLength={160} disabled={disabled} value={subtitle}
              aria-describedby="subtitle-hint"
              onChange={event => update({ title, subtitle: event.target.value })} />
          </label>
          <span id="subtitle-hint" className={styles.assetSectionSubtitle}>Leave blank to hide the subtitle.</span>
          {error && <span role="alert">{error}</span>}
          {message && <span role="status">{message}</span>}
          <div className={styles.headerActions}>
            <ActionButton type="button" disabled={disabled}
              onClick={() => update({ title: DEFAULT_TITLE, subtitle: DEFAULT_SUBTITLE })}>
              Restore default text
            </ActionButton>
            <ActionButton type="button" disabled={disabled || !changed} onClick={() => update(null)}>
              Cancel changes
            </ActionButton>
            <ActionButton type="submit" disabled={disabled || !changed || !title.trim()}>
              {saving ? "Saving..." : "Save header"}
            </ActionButton>
          </div>
        </div>
      </div>
    </form>
  );
}
