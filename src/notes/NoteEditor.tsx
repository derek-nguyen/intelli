import { Node } from '@tiptap/core';
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor } from '@tiptap/react';
import { Diagram } from './Diagram.tsx';
import { blocks, diagramChange, type Change } from './document.ts';

// Limit transactions to diagram attributes. ProseMirror never parses note HTML or receives raw URLs.
const documentNode = Node.create({ name: 'doc', topNode: true, content: 'block*' });
const text = Node.create({ name: 'text', group: 'inline' });
function prose(name: string, tag: string) {
  return Node.create({
    name,
    group: 'block',
    content: 'text*',
    renderHTML() {
      return [tag, 0];
    },
  });
}
const extensions = [
  documentNode,
  text,
  prose('paragraph', 'p'),
  prose('heading', 'h2'),
  prose('source', 'pre'),
];

export function NoteEditor({ raw, onEdit }: { raw: string; onEdit?: (change: Change) => void }) {
  const editor = useEditor(
    {
      editable: false,
      // This is structured reading content with interactive diagrams, not a text input.
      editorProps: { attributes: { role: 'group', 'aria-label': 'Note content' } },
      injectCSS: false,
      extensions: [
        ...extensions,
        Node.create({
          name: 'diagram',
          group: 'block',
          atom: true,
          addAttributes() {
            return { source: { default: '' }, data: { default: null }, unique: { default: false } };
          },
          renderHTML() {
            return ['div', 'Diagram'];
          },
          addNodeView() {
            return ReactNodeViewRenderer(({ node, updateAttributes }) => {
              const { source, data, unique } = node.attrs;
              return (
                <NodeViewWrapper>
                  <Diagram
                    data={data}
                    edit={
                      onEdit && unique
                        ? (next) => {
                            updateAttributes({ data: next });
                            onEdit(diagramChange(source, next));
                          }
                        : undefined
                    }
                  />
                  {!unique && onEdit && <p>Repeated diagram · read only</p>}
                </NodeViewWrapper>
              );
            });
          },
        }),
      ],
      content: { type: 'doc', content: blocks(raw) },
    },
    [raw, !!onEdit]
  );
  return (
    <article>
      <EditorContent editor={editor} />
      <details>
        <summary>Markdown source</summary>
        <pre>{raw}</pre>
      </details>
    </article>
  );
}
