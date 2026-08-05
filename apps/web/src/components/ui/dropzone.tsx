"use client";

import { useRef, useState, type ReactNode } from "react";
import { FileUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n-provider";

export function Dropzone({
  accept,
  extensions,
  multiple = true,
  disabled = false,
  onFiles,
  hint,
  className,
}: {
  /** input accept 属性，如 ".md,.txt" */
  accept: string;
  /** 拖拽文件的扩展名白名单（拖拽不受 accept 约束），如 ["md", "txt"] */
  extensions: string[];
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  hint?: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const accepted = (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    return extensions.includes(ext);
  };

  const handleFiles = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list).filter(accepted);
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ")) inputRef.current?.click();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (!disabled) handleFiles(e.dataTransfer.files);
      }}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center transition-all",
        dragOver
          ? "border-primary bg-accent/60 ring-2 ring-primary/20"
          : "hover:border-primary/50 hover:bg-muted/40",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      <div
        className={cn(
          "rounded-xl border border-border bg-muted p-2.5 transition-colors",
          dragOver ? "border-primary/40 bg-accent text-primary" : "text-muted-foreground group-hover:text-foreground",
        )}
      >
        <FileUp className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium">
        {dragOver ? t("ui.dropzone.release") : t("ui.dropzone.default")}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
