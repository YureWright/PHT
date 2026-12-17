import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter,
  drawSelection, rectangularSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, foldGutter, foldKeymap } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const phtmlHighlight = HighlightStyle.define([
  { tag: [t.tagName, t.angleBracket], color: '#7fb2ff' },
  { tag: [t.attributeName], color: '#E7FF3F' },
  { tag: [t.attributeValue, t.string], color: '#ffb27a' },
  { tag: [t.comment], color: '#5d6675', fontStyle: 'italic' },
  { tag: [t.propertyName], color: '#9fd6ff' },
  { tag: [t.number, t.unit], color: '#ff8f6b' },
  { tag: [t.keyword], color: '#ff7a9c' },
  { tag: [t.className, t.typeName], color: '#b7f26d' },
  { tag: [t.variableName], color: '#e6ebf2' },
  { tag: [t.operator], color: '#98a2b3' },
]);

const editorTheme = EditorView.theme({
  '&': {
    backgroundColor: '#0b0d12',
    color: '#e6ebf2',
    fontSize: '12.5px',
    height: '100%',
    minHeight: '280px',
  },
  '.cm-scroller': {
    fontFamily: '"JetBrains Mono", "SF Mono", "Cascadia Code", Consolas, "Courier New", monospace',
    lineHeight: '1.65',
    overflow: 'auto',
  },
  '.cm-content': { padding: '12px 0 24px', caretColor: '#E7FF3F' },
  '.cm-line': { padding: '0 14px' },
  '.cm-gutters': {
    backgroundColor: '#0b0d12',
    color: '#434b59',
    border: 'none',
    borderRight: '1px solid rgba(255,255,255,.06)',
    paddingRight: '4px',
  },
  '.cm-activeLineGutter': { backgroundColor: 'rgba(231,255,63,.06)', color: '#c9d2de' },
  '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,.035)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'rgba(231,255,63,.22) !important',
  },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#E7FF3F', borderLeftWidth: '2px' },
  '.cm-foldPlaceholder': { backgroundColor: '#1b2030', border: 'none', color: '#9aa4b2' },
  '.cm-matchingBracket': { backgroundColor: 'rgba(231,255,63,.16)', outline: '1px solid rgba(231,255,63,.4)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-tooltip': { backgroundColor: '#141821', border: '1px solid rgba(255,255,255,.1)' },
}, { dark: true });

export default function CodeEditor({ value, onChange, onApply, placeholder }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onApplyRef = useRef(onApply);
  const suppressRef = useRef(false);
  onChangeRef.current = onChange;
  onApplyRef.current = onApply;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const state = EditorState.create({
      doc: value || '',
      extensions: [
        lineNumbers(),
        foldGutter(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        drawSelection(),
        rectangularSelection(),
        indentOnInput(),
        bracketMatching(),
        history(),
        html({ matchClosingTags: true, autoCloseTags: true }),
        syntaxHighlighting(phtmlHighlight),
        EditorView.lineWrapping,
        keymap.of([
          {
            key: 'Mod-Enter',
            run: (view) => {
              onApplyRef.current?.(view.state.doc.toString());
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((upd) => {
          if (upd.docChanged && !suppressRef.current) {
            onChangeRef.current?.(upd.state.doc.toString());
          }
        }),
        editorTheme,
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      viewRef.current = null;
      view.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const cur = view.state.doc.toString();
    const next = value || '';
    if (next !== cur) {
      suppressRef.current = true;
      view.dispatch({ changes: { from: 0, to: cur.length, insert: next } });
      suppressRef.current = false;
    }
  }, [value]);

  return (
    <div className="code-editor-wrap" ref={hostRef} data-placeholder={placeholder || ''} />
  );
}