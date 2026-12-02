'use client';

// Side-effect module for grids that chart (`enableCharts`): everything in
// agGridSetup (the grid modules and the licence) plus integrated charts.
// It is imported only by components that render such a grid, so the grid and
// charts code does not ship with every page (finding P1). Grids that never chart
// import agGridSetup instead. The AGGridProvider component is kept for
// compatibility and just renders children.
//
// agGridSetup must be imported first: it sets the licence key, and
// IntegratedChartsModule.with() immediately forwards the grid's current key to the
// charts LicenseManager. Registering before the key is set would forward
// `undefined` and, when AgChartsSetup has already set the charts key, trigger
// "License Key being set multiple times with different values" and briefly clear it.
import "./agGridSetup";
import { ModuleRegistry } from "ag-grid-community";
import { IntegratedChartsModule } from "ag-grid-enterprise";
import { AgChartsEnterpriseModule } from "ag-charts-enterprise";

// Integrated charts take the whole charts library: their menu offers every chart type.
ModuleRegistry.registerModules([IntegratedChartsModule.with(AgChartsEnterpriseModule)]);

export function AGGridProvider({ children }: { children: React.ReactNode }) {
    return children;
}
