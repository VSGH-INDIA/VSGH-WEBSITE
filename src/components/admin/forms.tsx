"use client";
import { useActionState, useEffect, useState, useRef } from "react";
import type { ReactNode } from "react";
import { changeContent, manage } from "@/cms/admin-actions";
import { blockTypes, emptyBlock } from "@/cms/blocks";
import type { Fields } from "@/cms/structured";
export function AdminForm({ children }: { children: ReactNode }) {
  const [message, action, pending] = useActionState(manage, "");
  return (
    <form action={action}>
      {children}
      <button disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      <output aria-live="polite">{message}</output>
    </form>
  );
}
const label = (s: string) =>
  s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
function Field({
  name,
  value,
  onChange,
  choices,
}: {
  name: string;
  value: Fields;
  onChange: (v: Fields) => void;
  choices: Record<string, string[]>;
}) {
  const [newBlock, setNewBlock] =
    useState<(typeof blockTypes)[number]>("paragraph");
  if (Array.isArray(value))
    return (
      <fieldset>
        <legend>{label(name)}</legend>
        {value.map((v, i) => (
          <div className="cms-list-row" key={i}>
            <Field
              name={name + " " + (i + 1)}
              value={v}
              onChange={(n) =>
                onChange(value.map((item, j) => (j === i ? n : item)))
              }
              choices={choices}
            />
            <div>
              <button
                type="button"
                disabled={i === 0}
                onClick={() => {
                  const a = value.slice();
                  [a[i - 1], a[i]] = [a[i]!, a[i - 1]!];
                  onChange(a);
                }}
              >
                Move up
              </button>
              <button
                type="button"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
        {name === "blocks" && (
          <label>
            New block type
            <select
              value={newBlock}
              onChange={(e) => setNewBlock(e.target.value as typeof newBlock)}
            >
              {blockTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          onClick={() =>
            onChange([
              ...value,
              name === "blocks"
                ? (emptyBlock(newBlock) as Fields)
                : name === "faq"
                  ? { question: "", answer: "" }
                  : (choices[name]?.[0] ??
                    (typeof value[0] === "object"
                      ? structuredClone(value[0])
                      : "")),
            ])
          }
        >
          Add item
        </button>
      </fieldset>
    );
  if (value && typeof value === "object")
    return (
      <fieldset>
        <legend>{label(name)}</legend>
        {Object.entries(value).map(([k, v]) => (
          <Field
            key={k}
            name={k}
            value={v}
            choices={choices}
            onChange={(n) => onChange({ ...value, [k]: n })}
          />
        ))}
      </fieldset>
    );
  if (typeof value === "boolean")
    return (
      <label>
        <input
          type="checkbox"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
        />{" "}
        {label(name)}
      </label>
    );
  if (name === "type") return <p>Block type · {String(value)}</p>;
  const options = choices[name] ?? choices[name.replace(/ \d+$/, "")];
  if (options)
    return (
      <label>
        {label(name)}
        <select
          aria-label={label(name)}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        >
          {[...new Set([String(value ?? ""), ...options])].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
    );
  return (
    <label>
      {label(name)}
      <textarea
        aria-label={label(name)}
        value={String(value ?? "")}
        rows={String(value ?? "").length > 90 ? 3 : 1}
        onChange={(e) =>
          onChange(
            typeof value === "number" ? Number(e.target.value) : e.target.value,
          )
        }
      />
    </label>
  );
}
export function Editor({
  path,
  version,
  initial,
  allowed,
  choices,
}: {
  path: string;
  version: number;
  initial: Fields;
  allowed: string[];
  choices: Record<string, string[]>;
}) {
  const [data, setData] = useState(initial),
    [message, action, pending] = useActionState(changeContent, "");
  const formRef = useRef<HTMLFormElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const dirty = JSON.stringify(initial) !== JSON.stringify(data);
  useEffect(() => {
    if (
      !dirty ||
      pending ||
      !allowed.includes("save") ||
      message.startsWith("Revision changed")
    )
      return;
    const timeout = window.setTimeout(() => {
      if (formRef.current && saveRef.current)
        formRef.current.requestSubmit(saveRef.current);
    }, 12000);
    return () => window.clearTimeout(timeout);
  }, [data, dirty, pending, allowed, message]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="path" value={path} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="payload" value={JSON.stringify(data)} />
      <fieldset disabled={pending}>
        {allowed.includes("save") ? (
          <Field
            name="Page fields"
            value={data}
            onChange={setData}
            choices={choices}
          />
        ) : (
          <ReadFields data={data} />
        )}
      </fieldset>
      <label>
        Review note
        <textarea name="note" maxLength={1200} />
      </label>
      {(allowed.includes("rollback") || allowed.includes("restore")) && (
        <label>
          Prior revision
          <input name="target" type="number" min="1" max={version} />
        </label>
      )}
      <div className="cms-actions">
        {allowed.map((a) => (
          <button
            ref={a === "save" ? saveRef : undefined}
            name="action"
            key={a}
            value={a}
            disabled={pending || (dirty && a !== "save")}
          >
            {a === "technical" || a === "business"
              ? "Approve " + a + " review"
              : label(a)}
          </button>
        ))}
      </div>
      <output aria-live="polite">
        {pending
          ? "Saving…"
          : message ||
            (dirty ? "Unsaved changes · draft saves after 12 seconds" : "")}
      </output>
    </form>
  );
}
function ReadFields({ data }: { data: Fields }) {
  if (data && typeof data === "object")
    return (
      <dl>
        {Object.entries(data).map(([k, v]) => (
          <div key={k}>
            <dt>{label(k)}</dt>
            <dd>
              <ReadFields data={v} />
            </dd>
          </div>
        ))}
      </dl>
    );
  return <>{String(data ?? "")}</>;
}
