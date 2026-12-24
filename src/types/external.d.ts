declare module 'papaparse' {
  interface ParseResult<T = unknown> {
    data: T[];
  }
  interface ParseConfig {
    skipEmptyLines?: boolean;
  }
  const Papa: {
    parse<T = unknown>(input: string, config?: ParseConfig): ParseResult<T>;
  };
  export default Papa;
}

declare module 'read-excel-file/browser' {
  type Cell = string | number | boolean | Date | null;
  export default function readXlsxFile(file: File | Blob): Promise<Cell[][]>;
}
