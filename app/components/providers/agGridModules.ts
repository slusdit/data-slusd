// The AG Grid modules this app uses, registered by agGridSetup.
//
// Listing them (instead of AllEnterpriseModule) keeps unused Enterprise code out
// of the bundle: server-side and viewport row models, tree data, advanced filter,
// rich select, sparklines, formulas, notes, find, batch edit, the AI toolkit.
//
// Every Community feature stays available through AllCommunityModule; only the
// Enterprise list is selective. A feature whose module is missing does nothing
// and logs "AG Grid: error #200" (the linked page names the module) in the browser
// console, so when a grid starts using a new Enterprise feature, add its module
// here (the option's JSDoc names it in an @agModule tag).
//
// No side effects in this file. Integrated charts are added by AGGridProvider, for
// the grids that chart, after agGridSetup has set the licence key.
import { AllCommunityModule, type Module } from "ag-grid-community";
import {
  CellSelectionModule,
  ClipboardModule,
  ColumnMenuModule,
  ColumnsToolPanelModule,
  ContextMenuModule,
  ExcelExportModule,
  FiltersToolPanelModule,
  GroupFilterModule,
  MasterDetailModule,
  PdfExportModule,
  PivotModule,
  RowGroupingModule,
  RowGroupingPanelModule,
  SetFilterModule,
  ShowValuesAsModule,
  SideBarModule,
  StatusBarModule,
} from "ag-grid-enterprise";

export const GRID_MODULES: Module[] = [
  AllCommunityModule,

  // filtering: tick-list filter (the default for `filter: true`) and the Filters tool panel
  SetFilterModule,
  GroupFilterModule,
  FiltersToolPanelModule,

  // report grids: side bar with the Columns tool panel, status bar with counts and aggregates
  SideBarModule,
  ColumnsToolPanelModule,
  StatusBarModule,

  // grouping, aggregation and pivoting from the Columns tool panel and column menu
  RowGroupingModule,
  RowGroupingPanelModule,
  PivotModule,
  ShowValuesAsModule,

  // range selection (also what integrated charts chart), copy, and the right-click and column menus
  CellSelectionModule,
  ClipboardModule,
  ContextMenuModule,
  ColumnMenuModule,

  // exports: toolbar buttons use Excel; the right-click Export menu also offers PDF
  ExcelExportModule,
  PdfExportModule,

  // expandable rows: audit log before/after, grade distribution student lists
  MasterDetailModule,
];
