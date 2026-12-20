/**
 * 行列の柱（data / compare）— DOM の殻
 *
 * three を import しない。立体は Columns3D が lazy で runtime を読む。
 */

export { Columns3D } from './Columns3D'
export type { Columns3DProps } from './Columns3D'
export { FlatColumns } from './FlatColumns'
export type { FlatColumnsProps } from './FlatColumns'
export { ColumnsLegend } from './ColumnsLegend'
export type { ColumnsLegendProps } from './ColumnsLegend'
export {
  columnsModel,
  columnCellId,
  parseColumnCellId,
  columnsMaxHeight,
  drawableCells,
  COLUMN_FOOTPRINT,
  COLUMN_PLATE_HEIGHT,
} from './columnsModel'
export type {
  ColumnsCell,
  ColumnsCellKind,
  ColumnsCellRef,
  ColumnsModel,
  ColumnsModelInput,
} from './columnsModel'
export { columnColor, columnTextColor } from './columnsColor'
export type { ColumnsTone } from './columnsColor'
export { COLUMNS_MESSAGES, useColumnsMessages } from './columnsMessages'
export type { ColumnsMessages, ColumnsSummaryInput } from './columnsMessages'
