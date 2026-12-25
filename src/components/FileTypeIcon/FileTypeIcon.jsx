import React from "react";
import {
  FaFile, FaFileAlt, FaFileArchive, FaFileAudio, FaFileExcel,
  FaFileImage, FaFilePdf, FaFilePowerpoint, FaFileVideo, FaFileWord,
} from "react-icons/fa";
import styles from "./FileTypeIcon.module.scss";

// Display only. Upload validation and allowed formats live in utils/documentFile.
const formats = [
  ["pdf", FaFilePdf, "pdf", ["application/pdf"]],
  ["word", FaFileWord, "doc docx docm odt rtf", [
    "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.oasis.opendocument.text", "application/rtf",
  ]],
  ["spreadsheet", FaFileExcel, "xls xlsx xlsm csv tsv ods", [
    "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.oasis.opendocument.spreadsheet", "text/csv", "application/csv", "text/tab-separated-values",
  ]],
  ["presentation", FaFilePowerpoint, "ppt pptx pptm odp", [
    "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.oasis.opendocument.presentation",
  ]],
  ["image", FaFileImage, "jpg jpeg png gif webp svg avif bmp ico tiff tif heic", ["image"]],
  ["archive", FaFileArchive, "zip rar 7z tar gz bz2 xz", [
    "application/zip", "application/x-zip-compressed", "application/vnd.rar", "application/x-rar-compressed",
    "application/x-7z-compressed", "application/x-tar", "application/gzip",
  ]],
  ["video", FaFileVideo, "mp4 mov avi webm mkv m4v", ["video"]],
  ["audio", FaFileAudio, "mp3 wav m4a ogg aac flac", ["audio"]],
  ["text", FaFileAlt, "txt md log", ["text/plain", "text/markdown"]],
];

const byExtension = new Map();
const byMime = new Map();
for (const [kind, Icon, extensions, types] of formats) {
  const format = { kind, Icon };
  extensions.split(" ").forEach(extension => byExtension.set(extension, format));
  types.forEach(type => byMime.set(type, format));
}

export default function FileTypeIcon({ fileName, mimeType, compact = false }) {
  const mime = String(mimeType || "").split(";")[0].trim().toLowerCase();
  const extension = String(fileName || "").trim().toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  // Some browsers describe CSV files as plain text.
  const specific = mime !== "text/plain" && (byMime.get(mime) || byMime.get(mime.split("/")[0]));
  const { kind, Icon } = specific || byExtension.get(extension) || byMime.get(mime)
    || { kind: "unknown", Icon: FaFile };

  return <span aria-hidden="true" data-file-type={kind}
    className={`${styles.icon} ${compact ? styles.compact : ""}`}>
    <Icon focusable="false" />
  </span>;
}
