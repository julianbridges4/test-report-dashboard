import { useId, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiRequestError, uploadRun } from '../api/client';
import { formatBytes } from '../lib/format';

export const MAX_LABEL_LENGTH = 200;

const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

export function UploadPage() {
  const navigate = useNavigate();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [label, setLabel] = useState('');
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; file?: string } | null>(null);

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    setFiles((current) => {
      const seen = new Set(current.map(fileKey));
      return [...current, ...Array.from(list).filter((f) => !seen.has(fileKey(f)))];
    });
  }

  function removeFile(file: File) {
    setError(null);
    setFiles((current) => current.filter((f) => f !== file));
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (files.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const run = await uploadRun(files, label);
      navigate(`/runs/${run.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed.';
      // Server messages for a bad file start with its name, e.g. "broken.xml is not well-formed XML: …"
      const file =
        err instanceof ApiRequestError
          ? files.map((f) => f.name).find((name) => message.startsWith(`${name} `))
          : undefined;
      setError({ message, file });
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Upload results</h1>
      </div>
      <form className="card upload-form" onSubmit={onSubmit} noValidate>
        <div
          className={`dropzone${dragging ? ' is-dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <p className="dropzone-title">Drop JUnit XML files here</p>
          <p className="muted">All files in one upload form a single run. Up to 20 files, 10 MB each.</p>
          <label htmlFor={inputId} className="button">
            Choose files
          </label>
          <input
            ref={inputRef}
            id={inputId}
            className="sr-only"
            type="file"
            multiple
            accept=".xml,application/xml,text/xml"
            aria-label="JUnit XML files"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {files.length > 0 ? (
          <ul className="file-list" aria-label="Selected files">
            {files.map((file) => {
              const fileError = error?.file === file.name ? error.message : null;
              return (
                <li key={fileKey(file)} className={fileError ? 'has-error' : undefined}>
                  <div className="file-row">
                    <span className="file-name">{file.name}</span>
                    <span className="muted">{formatBytes(file.size)}</span>
                    <button type="button" className="button button-ghost" onClick={() => removeFile(file)} aria-label={`Remove ${file.name}`}>
                      Remove
                    </button>
                  </div>
                  {fileError ? (
                    <p className="field-error" role="alert">
                      {fileError}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        <div className="field">
          <label htmlFor={`${inputId}-label`}>Label (optional)</label>
          <input
            id={`${inputId}-label`}
            type="text"
            value={label}
            maxLength={MAX_LABEL_LENGTH}
            placeholder="e.g. nightly #42"
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>

        {error && !error.file ? (
          <div className="alert" role="alert">
            {error.message}
          </div>
        ) : null}

        <div className="form-actions">
          <button type="submit" className="button button-primary" disabled={files.length === 0 || submitting}>
            {submitting ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      </form>
    </>
  );
}
