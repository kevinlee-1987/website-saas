import * as React from "react";
import { cn } from "../lib/cn";

// 后台标准表格原语,统一表头/行高/分隔线/hover,替代各页面手写 <table> 样式。
// 配合 <Card className="overflow-hidden p-0"> 使用:
//   <Table>
//     <TableHead><Th>列</Th><Th align="right">操作</Th></TableHead>
//     <TableBody>{rows.map((r) => <Tr key={r.id}><Td>…</Td></Tr>)}</TableBody>
//   </Table>

export function Table({ className, children, ...rest }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full text-sm", className)} {...rest}>
        {children}
      </table>
    </div>
  );
}

// thead + 表头行合一:调用方只放 <Th>。
export function TableHead({ className, children, ...rest }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <thead>
      <tr className={cn("border-b border-border text-left text-xs text-text-soft", className)} {...rest}>
        {children}
      </tr>
    </thead>
  );
}

export function TableBody({ className, children, ...rest }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody className={className} {...rest}>
      {children}
    </tbody>
  );
}

type CellAlign = "left" | "center" | "right";

const alignClass: Record<CellAlign, string> = {
  left: "",
  center: "text-center",
  right: "text-right",
};

export interface ThProps extends Omit<React.ThHTMLAttributes<HTMLTableCellElement>, "align"> {
  align?: CellAlign;
}

export function Th({ className, align = "left", children, ...rest }: ThProps) {
  return (
    <th className={cn("px-4 py-3 font-medium", alignClass[align], className)} {...rest}>
      {children}
    </th>
  );
}

export function Tr({ className, children, ...rest }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "border-b border-border/60 transition-colors last:border-0 hover:bg-surface-2/40",
        className,
      )}
      {...rest}
    >
      {children}
    </tr>
  );
}

export interface TdProps extends Omit<React.TdHTMLAttributes<HTMLTableCellElement>, "align"> {
  align?: CellAlign;
}

export function Td({ className, align = "left", children, ...rest }: TdProps) {
  return (
    <td className={cn("px-4 py-3", alignClass[align], className)} {...rest}>
      {children}
    </td>
  );
}
