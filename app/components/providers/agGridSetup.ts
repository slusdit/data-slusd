'use client';

// Side-effect module: importing it registers the AG Grid modules this app uses
// (agGridModules.ts) and the licence, WITHOUT integrated charts.
//
// Grids that never chart (the admin grids, the audit log, interventions, the
// teacher grades dialog) import this file directly, so their pages do not
// download the ~2.4 MB charts library. Grids with `enableCharts` import
// AGGridProvider instead, which builds on this file.
import { ModuleRegistry } from "ag-grid-community";
import { LicenseManager } from "ag-grid-enterprise";
import { GRID_MODULES } from "./agGridModules";

const licenseKey = process.env.NEXT_PUBLIC_AG_GRID_LICENSE_KEY;
if (licenseKey) {
    LicenseManager.setLicenseKey(licenseKey);
}

ModuleRegistry.registerModules(GRID_MODULES);
