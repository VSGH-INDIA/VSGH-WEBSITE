"use client";
import { useActionState, useEffect, useState, useRef } from "react";
import type { ReactNode } from "react";
import { changeContent, manage } from "@/cms/admin-actions";
import { blockTypes, emptyBlock } from "@/cms/blocks";
import type { Fields } from "@/cms/structured";
export function EmployeePicker({
  people,
  initial,
  optional,
}: {
  people: { id: string; display_name: string; work_email: string }[];
  initial?: string;
  optional: boolean;
}) {
  const [filter, search] = useState("");
  const [chosen, choose] = useState(initial ?? "");
  return (
    <>
      <label>
        Find employee
        <input
          type="search"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <label>
        Responsible employee
        <select
          name="employee"
          value={chosen}
          required={!optional}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Unassigned</option>
          {people
            .filter(
              (p) =>
                p.id === chosen ||
                (p.display_name + " " + p.work_email)
                  .toLowerCase()
                  .includes(filter.trim().toLowerCase()),
            )
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.display_name} · {s.work_email}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}
export function AdminForm({
  children,
  label = "Save",
}: {
  children: ReactNode;
  label?: string;
}) {
  const [message, action, pending] = useActionState(manage, "");
  return (
    <form action={action}>
      {children}
      {pending && <progress aria-label="Saving changes" />}
      <button disabled={pending}>{pending ? "Saving…" : label}</button>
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
  const [filter, setFilter] = useState("");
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
  if (
    name === "canonicalPath" &&
    typeof value === "string" &&
    value.includes("/")
  ) {
    const base = value.slice(0, value.lastIndexOf("/") + 1);
    return (
      <label>
        Page slug{" "}
        <small>
          {base} · Lowercase words separated by hyphens. Earlier addresses
          redirect on publication.
        </small>
        <input
          type="text"
          aria-label="Page slug"
          value={value.slice(base.length)}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          onChange={(e) => onChange(base + e.target.value.replaceAll("/", ""))}
        />
      </label>
    );
  }
  if (name === "expiresOn")
    return (
      <label>
        Expires On
        <input
          aria-label="Expires On"
          type="date"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  if (name === "focusX" || name === "focusY")
    return (
      <label>
        {label(name)} (%)
        <input
          type="number"
          min={0}
          max={100}
          value={Number(value)}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </label>
    );
  const options = choices[name] ?? choices[name.replace(/ \d+$/, "")];
  if (options)
    return (
      <div>
        {name === "image" && (
          <>
            <strong>Replace image here</strong>
            <p>
              Only this use changes. Choose an approved image or upload a
              replacement in Media.
            </p>
          </>
        )}
        {options.length > 5 && (
          <label>
            Filter {label(name)} choices
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
        )}
        <label>
          {label(name)}
          <select
            aria-label={label(name)}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
          >
            {[
              ...new Set([
                String(value ?? ""),
                ...options.filter((o) =>
                  (choices["label:" + o]?.[0] ?? o)
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                ),
              ]),
            ].map((o) => (
              <option value={o} key={o}>
                {choices["label:" + o]?.[0] ?? (o || "None")}
              </option>
            ))}
          </select>
        </label>
      </div>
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
    <form ref={formRef} action={action} className="editform">
      {allowed.includes("save") && (
        <div className="draft-tools">
          <b>Draft {version}</b>{" "}
          <button
            type="button"
            disabled={!dirty || pending}
            onClick={() => setData(initial)}
          >
            Undo unsaved edits
          </button>
          {message.startsWith("Revision changed") && (
            <a href={""}>Reload latest revision</a>
          )}
        </div>
      )}
      <div
        className={
          path === "/" || path.startsWith("/it-solutions/") ? "editing" : ""
        }
      >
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
        {data &&
          typeof data === "object" &&
          !Array.isArray(data) &&
          (path === "/" || path.startsWith("/it-solutions/")) && (
            <aside className="livecard">
              <h2>Live draft preview</h2>
              <p>{String(data.title || "")}</p>
              {typeof data.headline === "string" && data.headline.trim() && (
                <h2>{data.headline}</h2>
              )}
              <p>{String(data.summary || "")}</p>
              {typeof data.image === "string" &&
                /^\/(images|media)\//.test(data.image) && (
                  <div
                    className="draft-photo"
                    role="img"
                    aria-label={String(data.alt || "Preview")}
                    style={{
                      backgroundImage:
                        "url(" + JSON.stringify(data.image) + ")",
                    }}
                  />
                )}
              <p>
                {Array.isArray(data.featured) &&
                  data.featured
                    .map((x) => String(x).split("/").pop())
                    .join(" · ")}
              </p>
              <small>
                Save and choose Preview this revision for the full page and
                device widths.
              </small>
            </aside>
          )}
      </div>
      <label>
        Review note
        <textarea name="note" maxLength={1200} />
      </label>
      {(allowed.includes("rollback") || allowed.includes("restore")) && (
        <label>
          Prior revision
          <select name="target" defaultValue="">
            <option value="">Choose a version below</option>
            {choices.versions?.map((v) => (
              <option value={v} key={v}>
                Revision {v} {choices["version:" + v]?.[0]}
              </option>
            ))}
          </select>
        </label>
      )}
      {allowed.some((a) =>
        ["publish", "archive", "unpublish", "rollback"].includes(a),
      ) && (
        <label>
          <input name="confirmed" type="checkbox" />
          Confirm public change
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
