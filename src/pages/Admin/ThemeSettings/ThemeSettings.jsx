import GuidanceNote from "../../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../../components/ActionButton/ActionButton";
import RecordIcon from "../../../components/RecordIcon/RecordIcon";
import React, { useMemo, useState } from "react";
import {
  FiCheck,
  FiDroplet,
  FiEdit2,
  FiPlus,
  FiRefreshCw,
  FiTrash2,
} from "react-icons/fi";
import { useNavigate } from "react-router-dom";

import { BASE_URL } from "../../../config/api";
import { useBranding } from "../../../context/BrandingContext";
import { createAuthFetch, safeReadJson } from "../../../utils/http";
import { getAvailableThemes } from "../../../utils/theme";
import { useUnsavedChange } from "../../../context/UnsavedChangesContext";

import styles from "./ThemeSettings.module.scss";

const INITIAL_FORM = {
  name: "",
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
  const invalid = draft !== null && !parseHex(draft);
  const update = text => {
    const hex = parseHex(text);
    setDraft(text);
    if (hex) onChange(name, hex);
  };
  return (
    <div className={styles.colorField}>
      <label htmlFor={`hex-${name}`}>{label}</label>
      <div className={styles.colorInputWrap}>
        <input id={`hex-${name}`} type="text" name={name} required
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

function ThemeSettings() {
  const navigate = useNavigate();
  const authFetch = useMemo(() => createAuthFetch(navigate), [navigate]);
  const { colorTheme, customThemes, refreshBranding } = useBranding();

  const [showCreator, setShowCreator] = useState(false);
  const [editingThemeId, setEditingThemeId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyAction, setBusyAction] = useState("");
  useUnsavedChange("theme-editor", showCreator || editingThemeId !== null);

  const themes = useMemo(
    () => getAvailableThemes(customThemes),
    [customThemes],
  );

  const customThemeCount = customThemes.length;
  const selectedTheme = colorTheme || "default";
  const isBusy = Boolean(busyAction);

  const readError = (data, fallback) =>
    data?.message || data?.detail || data?.error || fallback;

  const requestThemeChange = async (url, options, fallbackMessage) => {
    const response = await authFetch(url, options);
    const data = await safeReadJson(response);

    if (!response.ok) {
      throw new Error(readError(data, fallbackMessage));
    }

    await refreshBranding();
    return data;
  };

  const handleThemeChange = async (themeId) => {
    if (isBusy || themeId === selectedTheme) return;

    setBusyAction(`select-${themeId}`);
    setActionError("");

    try {
      await requestThemeChange(
        `${BASE_URL}/api/branding/theme`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ themeId }),
        },
        "The selected theme could not be applied.",
      );
    } catch (error) {
      setActionError(
        error.message || "The selected theme could not be applied.",
      );
    } finally {
      setBusyAction("");
    }
  };

  const updateField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setFormError("");
  };
  const handleFieldChange = event => updateField(event.target.name, event.target.value);

  const closeCreator = () => {
    setShowCreator(false);
    setEditingThemeId(null);
    setForm(INITIAL_FORM);
    setFormError("");
  };

  const handleSaveTheme = async (event) => {
    event.preventDefault();
    if (isBusy) return;

    const isEditing = Boolean(editingThemeId);
    setBusyAction(isEditing ? `update-${editingThemeId}` : "create");
    setFormError("");
    setActionError("");

    try {
      await requestThemeChange(
        isEditing
          ? `${BASE_URL}/api/branding/themes/${encodeURIComponent(editingThemeId)}`
          : `${BASE_URL}/api/branding/themes`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
        isEditing
          ? "The custom theme could not be updated."
          : "The custom theme could not be created.",
      );

      closeCreator();
    } catch (error) {
      setFormError(error.message || "The custom theme could not be saved.");
    } finally {
      setBusyAction("");
    }
  };

  const handleEditTheme = (theme) => {
    if (isBusy) return;

    setForm({ name: theme.name, ...theme.themeColors });
    setEditingThemeId(theme.id);
    setShowCreator(true);
    setFormError("");
    setActionError("");
  };

  const handleDeleteTheme = async (theme) => {
    if (isBusy) return;
    if (!window.confirm(`Delete the custom theme "${theme.name}"?`)) return;

    setBusyAction(`delete-${theme.id}`);
    setActionError("");

    try {
      await requestThemeChange(
        `${BASE_URL}/api/branding/themes/${encodeURIComponent(theme.id)}`,
        { method: "DELETE" },
        "The custom theme could not be deleted.",
      );

      if (editingThemeId === theme.id) closeCreator();
    } catch (error) {
      setActionError(
        error.message || "The custom theme could not be deleted.",
      );
    } finally {
      setBusyAction("");
    }
  };

  return (
    <section className={styles.themeSettings}>
      <header className={styles.pageHeader}>
        <div className={styles.headerIcon} aria-hidden="true">
          <FiDroplet />
        </div>

        <div className={styles.pageHeaderText}>
          <h2 className={styles.pageTitle}>Application color theme</h2>
          <p className={styles.pageSubtitle}>
            Select a built-in theme or create a custom theme for the whole
            application. Changes apply to every user and device.
          </p>
        </div>
      </header>

      <div className={styles.content} aria-busy={isBusy}>
        <div className={styles.toolbar}>
          <p className={styles.customThemeCount}>
            {customThemeCount} custom {customThemeCount === 1 ? "theme" : "themes"}
          </p>
          <ActionButton
            type="button"
            className={styles.createButton}
            onClick={() => {
              if (showCreator) {
                closeCreator();
              } else {
                setEditingThemeId(null);
                setForm(INITIAL_FORM);
                setShowCreator(true);
                setFormError("");
                setActionError("");
              }
            }}
            aria-expanded={showCreator}
            disabled={isBusy}
          >
            <FiPlus aria-hidden="true" />
            {showCreator && <RecordIcon type="close" />}{showCreator ? "Close editor" : "Create custom theme"}
          </ActionButton>
        </div>

        {actionError && <div className={styles.formError}>{actionError}</div>}

        {showCreator && (
          <form className={styles.creator} onSubmit={handleSaveTheme}>
            <div className={styles.creatorHeader}>
              <div>
                <h3>
                  {editingThemeId ? "Edit custom theme" : "Create a custom theme"}
                </h3>
                <p>
                  Type or paste a HEX color with or without #, or click the swatch.
                  Interaction shades and readable supporting colors are generated
                  automatically.
                </p>
              </div>
              <div className={styles.livePreview} aria-label="Theme color preview">
                {[form.primary, form.text, form.surface].map((color, index) => (
                  <span
                    key={`${color}-${index}`}
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>

            <label className={styles.nameField}>
              <span>Theme name</span>
              <input
                name="name"
                value={form.name}
                onChange={handleFieldChange}
                maxLength={40}
                placeholder="For example: Ocean Blue"
                required
                disabled={isBusy}
              />
            </label>

            <div className={styles.colorFields}>
              {COLOR_FIELDS.map(([name, label]) => (
                <ThemeColorField key={name} name={name} label={label}
                  value={form[name]} onChange={updateField} disabled={isBusy} />
              ))}
            </div>

            {formError && <div className={styles.formError}>{formError}</div>}

            <div data-action-group="section" className={styles.creatorActions}>
              <ActionButton
                type="submit"
                className={styles.saveThemeButton}
                disabled={isBusy}
              >
                <FiCheck aria-hidden="true" />
                {editingThemeId ? "Save theme changes" : "Save custom theme"}
              </ActionButton>
            </div>
          </form>
        )}

        <div
          className={styles.themeGrid}
          role="radiogroup"
          aria-label="Application color theme"
        >
          {themes.map((theme) => {
            const isSelected = selectedTheme === theme.id;

            return (
              <div key={theme.id} className={styles.themeCardWrap}>
                <ActionButton
                  type="button"
                  className={`${styles.themeCard} ${
                    isSelected ? styles.themeCardSelected : ""
                  }`}
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => handleThemeChange(theme.id)}
                  disabled={isBusy}
                >
                  <span className={styles.themeCardTop}>
                    <span className={styles.colorPreview} aria-hidden="true">
                      {theme.colors.map((color, index) => (
                        <span
                          key={`${color}-${index}`}
                          className={styles.colorCircle}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </span>

                    <span
                      className={`${styles.checkmark} ${
                        isSelected ? styles.checkmarkSelected : ""
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <FiCheck />}
                    </span>
                  </span>

                  <span className={styles.themeName}>{theme.name}</span>
                  <span className={styles.themeDescription}>{theme.description}</span>
                  <span className={styles.selectionStatus}>
                    {isSelected ? "Currently selected" : "Select theme"}
                  </span>
                </ActionButton>

                {theme.custom && (
                  <>
                    <ActionButton
                      type="button"
                      className={styles.editThemeButton}
                      onClick={() => handleEditTheme(theme)}
                      aria-label={`Edit ${theme.name}`}
                      title="Edit custom theme"
                      disabled={isBusy}
                    >
                      <FiEdit2 aria-hidden="true" />
                    </ActionButton>
                    <ActionButton
                      type="button"
                      className={styles.deleteThemeButton}
                      onClick={() => handleDeleteTheme(theme)}
                      aria-label={`Delete ${theme.name}`}
                      title="Delete custom theme"
                      disabled={isBusy}
                    >
                      <FiTrash2 aria-hidden="true" />
                    </ActionButton>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className={styles.footer}>
          <GuidanceNote className={styles.helpText}>
            <strong>Server-managed setting:</strong> The selected theme and custom
            themes are shared by every user and device. Browser storage is used
            only as a startup cache.
          </GuidanceNote>

          {selectedTheme !== "default" && (
            <ActionButton
              type="button"
              className={styles.restoreButton}
              onClick={() => handleThemeChange("default")}
              disabled={isBusy}
            >
              <FiRefreshCw aria-hidden="true" />
              Restore default theme
            </ActionButton>
          )}
        </div>
      </div>
    </section>
  );
}

export default ThemeSettings;
