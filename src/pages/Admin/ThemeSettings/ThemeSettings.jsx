import { DEFAULT_TITLE, DEFAULT_SUBTITLE } from "../../../utils/brandingText";
import { UploadDropzone } from "../../../components/UploadAndAttach/UploadAndAttach";
import ActionButton from "../../../components/ActionButton/ActionButton";

import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  FiCheck,
  FiDroplet,
  FiEdit2,
  FiPlus,
  FiCopy,
  FiUploadCloud,
  FiTrash2,
} from "react-icons/fi";
import { useNavigate } from "react-router-dom";

import { BASE_URL } from "../../../config/api";
import { useBranding } from "../../../context/BrandingContext";
import { createAuthFetch, safeReadJson } from "../../../utils/http";
import { buildCustomVariables, getAvailableThemes } from "../../../utils/theme";
import { useUnsavedChange } from "../../../context/UnsavedChangesContext";

import styles from "./ThemeSettings.module.scss";

const DEFAULT_COLORS = {
  primary: "#4a90e2",
  background: "#ffffff",
  surface: "#ffffff",
  text: "#111827",
  success: "#1f9d55",
  warning: "#f59e0b",
  danger: "#e74c3c",
};

const COLOR_FIELDS = [
  ["primary", "Primary color"],
  ["background", "Page background"],
  ["surface", "Cards and surfaces"],
  ["text", "Main text"],
  ["success", "Success"],
  ["warning", "Warning"],
  ["danger", "Danger"],
];

const parseHex = text => {
  const digits = text.trim().replace(/^#/, "");
  return /^[a-f\d]{6}$/i.test(digits) ? "#" + digits.toUpperCase() : null;
};

function ThemeColorField({ name, label, value, disabled, onChange }) {
  const [draft, setDraft] = useState(null);
  const invalid = draft !== null && !!draft.trim() && !parseHex(draft);
  const update = text => {
    const hex = parseHex(text);
    setDraft(text);
    if (hex || !text.trim()) onChange(name, hex || DEFAULT_COLORS[name]);
  };
  return (
    <div className={styles.colorField}>
      <label htmlFor={`hex-${name}`}>{label}</label>
      <div className={styles.colorInputWrap}>
        <input id={`hex-${name}`} type="text" name={name}
          value={draft ?? value.toUpperCase()} disabled={disabled}
          autoComplete="off" spellCheck={false} placeholder="#006CB2"
          pattern="#?[a-fA-F0-9]{6}" title="Enter six HEX digits, for example #006CB2"
          aria-invalid={invalid} aria-describedby={invalid ? `error-${name}` : undefined}
          onFocus={event => event.target.select()}
          onChange={event => update(event.target.value)}
          onBlur={() => { if (!invalid) setDraft(null); }}
          onPaste={event => {
            const hex = parseHex(event.clipboardData.getData("text/plain"));
            if (hex) {
              event.preventDefault();
              update(hex);
            }
          }} />
        <input type="color" value={value} disabled={disabled} aria-label={`Pick ${label.toLowerCase()}`}
          onChange={event => { setDraft(null); onChange(name, event.target.value); }} />
      </div>
      {invalid && <small id={`error-${name}`}>Use six HEX digits, e.g. #006CB2.</small>}
    </div>
  );
}

const endpoint = BASE_URL + "/api/branding";

function paletteOf(theme) {
  return theme?.themeColors || { ...DEFAULT_COLORS, primary: theme?.colors[0] || DEFAULT_COLORS.primary };
}

function useFilePreview(file, fallback) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return file ? url : fallback;
}

function BrandPreview({ palette, profile }) {
  const variables = buildCustomVariables(palette);
  const title = profile.applicationTitle?.trim() || DEFAULT_TITLE;
  const subtitle = profile.hideSubtitle || profile.applicationSubtitle === ""
    ? "" : profile.applicationSubtitle?.trim() || DEFAULT_SUBTITLE;
  return (
    <div className={styles.sample} style={variables}>
      <div className={styles.tabSample}>
        <img src={profile.favicon || "/favicon.ico"} alt="" />{title}
      </div>
      <div className={styles.sampleHeader}>
        <div><strong>{title}</strong>{subtitle && <em>{subtitle}</em>}</div>
        <img src={profile.logo || "/logo.png"} alt="" />
      </div>
    </div>
  );
}

function AssetField({ name, file, reset, existing, change, disabled }) {
  const logo = name === "logo";
  const label = logo ? "Application logo" : "Browser favicon";
  const input = useRef(null);
  return (
    <div className={styles.asset}>
      <strong>{label}</strong>
      <input ref={input} hidden type="file" aria-label={label} disabled={disabled}
        accept={logo ? ".jpg,.jpeg,.png" : ".png,.ico"}
        onChange={event => {
          if (event.target.files[0]) change(event.target.files[0], false);
          event.target.value = "";
        }} />
      <UploadDropzone disabled={disabled} onClick={() => input.current?.click()}
        onDragOver={event => event.preventDefault()}
        onDrop={event => {
          event.preventDefault();
          if (!disabled && event.dataTransfer.files[0]) change(event.dataTransfer.files[0], false);
        }}>
        <FiUploadCloud aria-hidden="true" />
        <span>Choose a {name}, or drag and drop it here</span>
        <small>{logo ? "PNG or JPEG up to 4 MB" : "PNG or ICO up to 2 MB"}</small>
      </UploadDropzone>
      <span role="status">{file?.name || (reset || !existing ? "Using default" : "Using saved image")}</span>
      {(file || reset) && <ActionButton type="button" className={styles.restoreButton} disabled={disabled}
        onClick={() => change(null, false)}>Undo {name} change</ActionButton>}
      {existing && !reset && <ActionButton type="button" className={styles.restoreButton} disabled={disabled}
        onClick={() => change(null, true)}>Use default {name}</ActionButton>}
    </div>
  );
}

function ThemeEditor({ theme, source, duplicate, busy, onSave, onClose }) {
  const editing = Boolean(theme && !duplicate);
  const fixed = editing && !theme.custom;
  const [palette, setPalette] = useState(() => paletteOf(theme));
  const [name, setName] = useState(duplicate ? theme.name.slice(0, 33) + " (copy)" : theme?.name || "");
  const [title, setTitle] = useState(source.applicationTitle ?? "");
  const [subtitle, setSubtitle] = useState(source.applicationSubtitle ?? "");
  const [hidden, setHidden] = useState(source.applicationSubtitle === "");
  const [assets, setAssets] = useState({});
  const [error, setError] = useState("");
  const heading = useRef(null);
  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView?.({ block: "nearest" });
  }, []);
  const logo = useFilePreview(assets.logo, assets.resetLogo ? null : source.logo);
  const favicon = useFilePreview(assets.favicon, assets.resetFavicon ? null : source.favicon);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const body = new FormData();
    const profile = {
      id: editing ? theme.id : null,
      duplicateFrom: duplicate ? theme.id : null,
      palette: fixed ? null : { ...palette, name: name.trim() },
      applicationTitle: title.trim(), applicationSubtitle: subtitle.trim(),
      hideSubtitle: hidden, resetLogo: !!assets.resetLogo, resetFavicon: !!assets.resetFavicon,
    };
    body.append("profile", new Blob([JSON.stringify(profile)], { type: "application/json" }));
    if (assets.logo) body.append("logo", assets.logo);
    if (assets.favicon) body.append("favicon", assets.favicon);
    try {
      await onSave(body);
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <form className={styles.creator} onSubmit={submit}>
      <div className={styles.creatorHeader}>
        <div>
          <h3 ref={heading} tabIndex={-1}>{editing ? "Edit " + theme.name : duplicate ? "Duplicate theme" : "Create a custom theme"}</h3>
          <p>Blank fields use application defaults. The title, subtitle and images will be public when active.</p>
          <p>{editing && theme.active ? "Saving updates the active theme for everyone." : "Save to the library, then activate when ready."}</p>
        </div>
      </div>
      <div className={styles.editorGrid}>
        <div>
          {!fixed && <label className={styles.nameField}>Theme name
            <input required maxLength={40} pattern=".*\S.*" value={name} disabled={busy}
              onChange={event => setName(event.target.value)} />
          </label>}
          <label className={styles.nameField}>Application title
            <input maxLength={80} placeholder={DEFAULT_TITLE} value={title} disabled={busy}
              onChange={event => setTitle(event.target.value)} />
          </label>
          <label className={styles.nameField}>Application subtitle
            <input maxLength={160} placeholder={DEFAULT_SUBTITLE} value={subtitle} disabled={busy || hidden}
              onChange={event => setSubtitle(event.target.value)} />
          </label>
          <div className={styles.textActions}>
          <label><input type="checkbox" checked={hidden} disabled={busy}
            onChange={event => setHidden(event.target.checked)} /> Hide subtitle</label>
          <ActionButton className={styles.restoreButton} type="button" disabled={busy}
            onClick={() => { setTitle(""); setSubtitle(""); setHidden(false); }}>Restore default text</ActionButton>
          </div>
        </div>
        <div>
          <h4>Live preview</h4>
          <BrandPreview palette={palette} profile={{ applicationTitle: title, applicationSubtitle: subtitle || null,
            hideSubtitle: hidden, logo, favicon }} />
        </div>
      </div>
      <div className={styles.editorGrid}>
        {["logo", "favicon"].map(key => {
          const resetKey = key === "logo" ? "resetLogo" : "resetFavicon";
          return <AssetField key={key} name={key} file={assets[key]} existing={source[key]}
            reset={assets[resetKey]} disabled={busy} change={(file, reset) => {
              if (file && file.size > (key === "logo" ? 4 : 2) * 1024 * 1024) {
                setError("Choose a smaller " + key + ".");
                return;
              }
              setError("");
              setAssets(current => ({ ...current, [key]: file, [resetKey]: reset }));
            }} />;
        })}
      </div>
      {fixed ? <p>Duplicate this built-in theme to customise its colours.</p> : <>
        <p>Paste HEX values or use the swatches. Clear a value to restore its default colour.</p>
        <div className={styles.colorFields}>
          {COLOR_FIELDS.map(([key, label]) => <ThemeColorField key={key} name={key} label={label}
            value={palette[key]} disabled={busy} onChange={(field, value) =>
              setPalette(current => ({ ...current, [field]: value }))} />)}
        </div>
      </>}
      {error && <div role="alert" className={styles.formError}>{error}</div>}
      <div className={styles.creatorActions}>
        <ActionButton type="submit" className={styles.saveThemeButton} disabled={busy}>
          <FiCheck aria-hidden="true" />{editing ? "Save theme changes" : "Save custom theme"}
        </ActionButton>
        <ActionButton type="button" className={styles.restoreButton} disabled={busy} onClick={onClose}>Close editor</ActionButton>
      </div>
    </form>
  );
}

function ThemeCard({ theme, authFetch, disabled, atLimit, edit, activate, remove }) {
  const [profile, setProfile] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setProfile(null);
    async function load() {
      try {
        const response = await authFetch(endpoint + "/profiles/" + encodeURIComponent(theme.id));
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (current) setProfile(result);
      } catch {
        if (current) setProfile(false);
      }
    }
    load();
    return () => { current = false; };
  }, [authFetch, theme.id, retry]);

  return (
    <article className={styles.themeCard + (theme.active ? " " + styles.themeCardSelected : "")}>
      <label className={styles.themeCardTop}>
        <strong className={styles.themeName}>{theme.name}</strong>
        <span className={styles.colorPreview} aria-hidden="true">
          {theme.colors.map((color, i) => <span key={i} className={styles.colorCircle} style={{ backgroundColor: color }} />)}
        </span>
        <span className={styles.selector}>
          <input type="radio" name="branding-theme" checked={theme.active}
            aria-label={"Activate " + theme.name} disabled={disabled || !profile} onChange={activate} />
          <span className={styles.checkmark} aria-hidden="true"><FiCheck /></span>
        </span>
      </label>
      {profile ? <BrandPreview palette={paletteOf(theme)} profile={profile} /> :
        profile === false ? <div role="alert">Preview unavailable. <ActionButton type="button" className={styles.restoreButton}
          onClick={() => setRetry(retry + 1)}>Retry</ActionButton></div> : <span>Loading preview...</span>}
      <div className={styles.cardActions}>
        <span className={styles.selectionStatus}>{theme.active ? "Currently selected" : "Select theme"}</span>
        <ActionButton type="button" className={styles.editThemeButton} aria-label={"Edit " + theme.name}
          title="Edit theme" disabled={disabled || !profile} onClick={() => edit(profile, false)}><FiEdit2 /></ActionButton>
        <ActionButton type="button" className={styles.editThemeButton} aria-label={"Duplicate " + theme.name}
          title="Duplicate theme" disabled={disabled || atLimit || !profile} onClick={() => edit(profile, true)}><FiCopy /></ActionButton>
        {theme.custom && !theme.active && <ActionButton type="button" className={styles.deleteThemeButton}
          aria-label={"Delete " + theme.name} title="Delete theme" disabled={disabled || !profile} onClick={remove}><FiTrash2 /></ActionButton>}
      </div>
    </article>
  );
}

export default function ThemeSettings() {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const { colorTheme, customThemes, applyBranding, brandingLoading } = useBranding();
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const limit = customThemes.length >= 12;
  const disabled = busy || !!editor || brandingLoading;
  useUnsavedChange("theme-editor", !!editor);

  function open(theme, source = {}, duplicate = false) {
    setError("");
    setMessage("");
    setEditor({ theme, source, duplicate });
  }

  async function change(path, options, success) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await authFetch(endpoint + path, options);
      const data = await safeReadJson(response);
      if (!response.ok || !data?.colorTheme) {
        throw new Error(data?.message || data?.detail || "Could not save this theme. Please try again.");
      }
      applyBranding(data);
      setMessage(success);
      setEditor(null);
      if (path === "/profiles") setRevision(value => value + 1);
    } catch (failure) {
      if (editor) throw failure;
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.themeSettings}>
      <header className={styles.pageHeader}>
        <div className={styles.headerIcon} aria-hidden="true"><FiDroplet /></div>
        <div className={styles.pageHeaderText}>
          <h2 className={styles.pageTitle}>Application branding &amp; themes</h2>
          <p className={styles.pageSubtitle}>Activate a theme to change the colours, title, subtitle, logo and browser icon for everyone.</p>
        </div>
      </header>
      <div className={styles.content} aria-busy={busy}>
        <div className={styles.toolbar}>
          <p className={styles.customThemeCount}>{customThemes.length} of 12 custom themes{limit && " (limit reached)"}</p>
          {!editor && <ActionButton type="button" className={styles.createButton} disabled={disabled || limit}
            onClick={() => open(null)}><FiPlus />Create custom theme</ActionButton>}
        </div>
        {error && <div role="alert" className={styles.formError}>{error}</div>}
        {message && <p role="status">{message}</p>}
        {editor && <ThemeEditor {...editor} busy={busy} onClose={() => setEditor(null)}
          onSave={body => change("/profiles", { method: "POST", body }, "Theme saved.")} />}
        <div className={styles.themeGrid}>
          {getAvailableThemes(customThemes).map(item => {
            const theme = { ...item, active: item.id === colorTheme };
            return <ThemeCard key={item.id + ":" + revision} theme={theme} authFetch={authFetch}
              disabled={disabled} atLimit={limit} edit={(source, copy) => open(theme, source, copy)}
              activate={() => change("/theme", {
                method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ themeId: item.id }),
              }, item.name + " is active.")}
              remove={() => {
                if (window.confirm("Delete " + theme.name + " and its saved branding?")) {
                  change("/themes/" + encodeURIComponent(item.id), { method: "DELETE" }, "Theme deleted.");
                }
              }} />;
          })}
        </div>
      </div>
    </section>
  );
}
