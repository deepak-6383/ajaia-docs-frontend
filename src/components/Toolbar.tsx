import { useEditorState, type Editor } from "@tiptap/react";

type Level = 1 | 2 | 3;

export function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      block: ([1, 2, 3] as Level[]).find((level) => editor.isActive("heading", { level })) ?? 0,
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      strike: editor.isActive("strike"),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      blockquote: editor.isActive("blockquote"),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  function toggle(label: string, active: boolean, face: React.ReactNode, run: () => void) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={active}
        onMouseDown={(e) => e.preventDefault()} // Keep the text selection.
        onClick={run}
      >
        {face}
      </button>
    );
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <button type="button" aria-label="Undo" title="Undo" disabled={!state.canUndo} onClick={() => chain().undo().run()}>↶</button>
      <button type="button" aria-label="Redo" title="Redo" disabled={!state.canRedo} onClick={() => chain().redo().run()}>↷</button>
      <span className="divider" />
      <select
        aria-label="Text style"
        value={state.block}
        onChange={(e) => {
          const level = Number(e.target.value);
          if (level === 0) chain().setParagraph().run();
          else chain().setHeading({ level: level as Level }).run();
        }}
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <span className="divider" />
      {toggle("Bold", state.bold, <b>B</b>, () => chain().toggleBold().run())}
      {toggle("Italic", state.italic, <i>I</i>, () => chain().toggleItalic().run())}
      {toggle("Underline", state.underline, <u>U</u>, () => chain().toggleUnderline().run())}
      {toggle("Strikethrough", state.strike, <s>S</s>, () => chain().toggleStrike().run())}
      <span className="divider" />
      {toggle("Bulleted list", state.bulletList, <ListIcon />, () => chain().toggleBulletList().run())}
      {toggle("Numbered list", state.orderedList, <ListIcon numbered />, () => chain().toggleOrderedList().run())}
      {toggle("Quote", state.blockquote, "❝", () => chain().toggleBlockquote().run())}
    </div>
  );
}

function ListIcon({ numbered = false }: { numbered?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M7.5 4h9M7.5 9h9M7.5 14h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {[4, 9, 14].map((y, i) =>
        numbered ? (
          <text key={y} x="1" y={y + 2.2} fontSize="6.5" fontWeight="600" fill="currentColor">{i + 1}</text>
        ) : (
          <circle key={y} cx="2.8" cy={y} r="1.4" fill="currentColor" />
        ),
      )}
    </svg>
  );
}
