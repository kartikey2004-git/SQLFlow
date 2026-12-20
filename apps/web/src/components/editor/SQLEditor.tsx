"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import type { OnMount } from "@monaco-editor/react";
import type { SampleTable } from "@sql-learn/types";
import { EditorSkeleton } from "@/components/skeletons";

type MonacoEditorInstance = Parameters<OnMount>[0];
type EditorModel = NonNullable<ReturnType<MonacoEditorInstance["getModel"]>>;
type EditorPosition = NonNullable<ReturnType<MonacoEditorInstance["getPosition"]>>;

interface SQLEditorProps {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  schema?: SampleTable[];
}

const editorOptions = (disabled: boolean) => ({
  ariaLabel: "SQL query editor",
  readOnly: disabled,
  domReadOnly: disabled,
  selectOnLineNumbers: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fontSize: 13,
  fontFamily: "var(--font-geist-mono), 'SF Mono', 'Monaco', 'Inconsolata', 'Roboto Mono', 'Source Code Pro', monospace",
  lineNumbers: "on" as const,
  renderLineHighlight: "line" as const,
  automaticLayout: true,
  wordWrap: "on" as const,
  lineNumbersMinChars: 3,
  padding: { top: 16, bottom: 16 },
  contextmenu: !disabled,
  quickSuggestions: !disabled,
  suggestOnTriggerCharacters: !disabled,
  parameterHints: { enabled: !disabled },
  folding: !disabled,
  renderWhitespace: "selection" as const,
  guides: {
    indentation: false,
    bracketPairs: false,
    highlightActiveIndentation: false,
  },
  suggest: {
    showKeywords: true,
    showSnippets: true,
  },
  wordBasedSuggestions: "off" as const,
});

export default function SQLEditor({
  value,
  onChange,
  onRun,
  disabled = false,
  placeholder = "Write your SQL query here...",
  ariaLabel = "SQL query editor",
  schema,
}: SQLEditorProps) {
  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const onRunRef = useRef(onRun);
  const valueRef = useRef(value);
  const schemaRef = useRef(schema);
  const completionRef = useRef<{ dispose: () => void } | null>(null);
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse) and (max-width: 768px)");
    const update = () => setUseFallback(query.matches);
    update();
    query.addEventListener("change", update);

    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    schemaRef.current = schema;
  }, [schema]);

  useEffect(() => () => completionRef.current?.dispose(), []);

  const options = useMemo(() => ({ ...editorOptions(disabled), ariaLabel }), [disabled, ariaLabel]);

  const handleEditorDidMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor;

      // A saved draft can arrive before Monaco finishes mounting; apply the latest value now.
      if (editor.getValue() !== valueRef.current) editor.setValue(valueRef.current);

      monaco.editor.defineTheme("sqlflow", {
        base: "vs",
        inherit: true,
        rules: [
          { token: "keyword.sql", foreground: "047857", fontStyle: "bold" },
          { token: "operator.sql", foreground: "525252" },
          { token: "string.sql", foreground: "0f766e" },
          { token: "number.sql", foreground: "b45309" },
          { token: "comment.sql", foreground: "737373", fontStyle: "italic" },
          { token: "predefined.sql", foreground: "1d4ed8" },
        ],
        colors: {
          "editor.background": "#ffffff",
          "editor.lineHighlightBackground": "#f5fbf8",
          "editorLineNumber.foreground": "#737373",
          "editor.selectionBackground": "#05966933",
        },
      });

      monaco.editor.setTheme("sqlflow");

      completionRef.current?.dispose();
      completionRef.current = monaco.languages.registerCompletionItemProvider("sql", {
        provideCompletionItems: (model: EditorModel, position: EditorPosition) => {
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };

          const tables = schemaRef.current ?? [];
          const seen = new Set<string>();
          const suggestions = [
            ...tables.map((table) => ({
              label: table.tableName,
              kind: monaco.languages.CompletionItemKind.Struct,
              insertText: table.tableName,
              detail: "table",
              range,
            })),
            ...tables.flatMap((table) =>
              table.columns
                .filter((column) => !seen.has(column.columnName) && seen.add(column.columnName))
                .map((column) => ({
                  label: column.columnName,
                  kind: monaco.languages.CompletionItemKind.Field,
                  insertText: column.columnName,
                  detail: `${table.tableName}.${column.columnName} · ${column.dataType}`,
                  range,
                })),
            ),
          ];

          return { suggestions };
        },
      });

      editor.addAction({
        id: "run-sql",
        label: "Run SQL query",
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
        run: () => onRunRef.current?.(),
      });
    },
    [],
  );

  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();

    if (editor && model && editor.getValue() !== value) {
      // Model-level edit: editor.executeEdits is silently ignored while the editor is read-only
      // (the sandbox is still preparing), which would drop a restored draft.
      model.pushEditOperations([], [{ range: model.getFullModelRange(), text: value }], () => null);
    }
  }, [value]);

  useEffect(() => {
    const handleResize = () => editorRef.current?.layout();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleChange = useCallback(
    (next: string | undefined) => {
      onChange(next ?? "");
    },
    [onChange],
  );

  if (useFallback) {
    return (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") onRun?.();
        }}
        readOnly={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="h-full w-full resize-none bg-white p-4 font-mono text-[13px] text-neutral-900 outline-none"
      />
    );
  }

  return (
    <div className="sql-editor-wrapper">
      {!value && placeholder && (
        <div className="pointer-events-none absolute left-[62px] top-4 z-[1] font-mono text-[13px] italic text-neutral-500">
          {placeholder}
        </div>
      )}
      <Editor
        height="100%"
        language="sql"
        defaultValue={value}
        onChange={handleChange}
        onMount={handleEditorDidMount}
        theme="vs"
        options={options}
        loading={<EditorSkeleton />}
      />
      <style jsx>{`
        .sql-editor-wrapper {
          width: 100%;
          height: 100%;
          position: relative;
        }

        :global(.monaco-editor) {
          outline: none;
        }

        :global(.monaco-editor .monaco-editor-background),
        :global(.monaco-editor .margin) {
          background-color: #ffffff;
        }
      `}</style>
    </div>
  );
}
