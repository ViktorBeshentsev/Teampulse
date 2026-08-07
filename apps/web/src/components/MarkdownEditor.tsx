import { useMemo } from "react";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CreateLink,
  headingsPlugin,
  imagePlugin,
  InsertImage,
  linkPlugin,
  listsPlugin,
  ListsToggle,
  markdownShortcutPlugin,
  MDXEditor,
  quotePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  UndoRedo,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { uploadImage } from "../api/uploads";

interface MarkdownEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

function MarkdownEditor({ value, onChange, placeholder, autoFocus }: MarkdownEditorProps) {
  const plugins = useMemo(
    () => [
      headingsPlugin(),
      listsPlugin(),
      quotePlugin(),
      thematicBreakPlugin(),
      linkPlugin(),
      markdownShortcutPlugin(),
      imagePlugin({ imageUploadHandler: (file) => uploadImage(file).then((res) => res.url) }),
      toolbarPlugin({
        toolbarContents: () => (
          <>
            <UndoRedo />
            <BoldItalicUnderlineToggles />
            <BlockTypeSelect />
            <ListsToggle />
            <CreateLink />
            <InsertImage />
          </>
        ),
      }),
    ],
    [],
  );

  return (
    <MDXEditor
      markdown={value}
      onChange={onChange}
      plugins={plugins}
      placeholder={placeholder}
      autoFocus={autoFocus}
      contentEditableClassName="prose prose-sm max-w-none min-h-16"
      className="rounded border border-slate-300 text-sm"
    />
  );
}

export default MarkdownEditor;
