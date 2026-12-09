"use client";
import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { sql, SQLite } from "@codemirror/lang-sql";
import { EditorView, keymap } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

const theme = EditorView.theme(
  {
    "&": { backgroundColor: "rgb(11 7 7 / 0.7)", color: "#f1e9e1", fontSize: "15px", borderRadius: "14px" },
    ".cm-content": { fontFamily: "var(--font-mono)", padding: "16px 4px", caretColor: "#ffb070" },
    ".cm-gutters": { backgroundColor: "transparent", border: "none", color: "#5c4c45" },
    ".cm-activeLine": { backgroundColor: "rgb(241 233 225 / 0.035)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "#b9aba0" },
    "&.cm-focused": { outline: "none" },
    ".cm-cursor": { borderLeftColor: "#ffb070", borderLeftWidth: "2px" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "rgb(214 48 31 / 0.35) !important" },
    ".cm-tooltip": { backgroundColor: "#201311", border: "1px solid rgb(241 233 225 / 0.15)", borderRadius: "10px" },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "#d6301f", color: "#fff" },
    ".cm-placeholder": { color: "#6f5f57" },
  },
  { dark: true },
);

const highlight = HighlightStyle.define([
  { tag: t.keyword, color: "#ff6a4d", fontWeight: "600" },
  { tag: [t.string, t.special(t.string)], color: "#ffb070" },
  { tag: t.number, color: "#bfe8ec" },
  { tag: [t.function(t.variableName), t.standard(t.name)], color: "#bfe8ec" },
  { tag: t.comment, color: "#6f5f57", fontStyle: "italic" },
  { tag: [t.operator, t.punctuation], color: "#b9aba0" },
  { tag: t.name, color: "#f1e9e1" },
]);


const NO_SCHEMA: Record<string, string[]> = {};

export function SqlEditor({
  value,
  onChange,
  onRun,
  blockPaste,
  minHeight = "170px",
  onView,
  schema = NO_SCHEMA,
}: {
  value: string;
  onChange: (v: string) => void;
  onRun: () => void;
  blockPaste?: boolean;
  minHeight?: string;
  onView?: (v: EditorView) => void;
  schema?: Record<string, string[]>;
}) {
  const extensions = useMemo(
    () => [
      sql({ dialect: SQLite, schema, upperCaseKeywords: true }),
      syntaxHighlighting(highlight),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              onRun();
              return true;
            },
          },
        ]),
      ),
      EditorView.lineWrapping,
      EditorView.domEventHandlers({
        paste: (e) => {
          if (!blockPaste) return false;
          e.preventDefault();
          return true;
        },
      }),
    ],
    [onRun, blockPaste, schema],
  );
  return (
    <div className="rounded-[14px] ring-1 ring-line focus-within:ring-tungsten/60 transition-shadow">
      <CodeMirror
        value={value}
        onChange={onChange}
        theme={theme}
        extensions={extensions}
        placeholder="-- write your query here, then press Ctrl+Enter"
        basicSetup={{ foldGutter: false, highlightActiveLine: true, autocompletion: true, lineNumbers: true }}
        minHeight={minHeight}
        onCreateEditor={(v) => onView?.(v)}
      />
    </div>
  );
}
