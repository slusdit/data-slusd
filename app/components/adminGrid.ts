// Shared layout for the admin page grids (users, roles, reports, categories, AI fragments, audit log).
//
// The lists scroll instead of paging: the grid only draws the rows in view, so a long
// list costs nothing, and search, sort and select-all work over everything at once.

/**
 * Fills the window below the page header and the grid's toolbar, so the grid's own
 * scrollbar is the only one needed. Never shorter than about ten rows.
 */
export const ADMIN_GRID_HEIGHT = "h-[calc(100vh-280px)] min-h-[480px]";

/** Row counts at the bottom of the grid, in place of the pager: total, filtered, selected. */
export const ADMIN_STATUS_BAR = {
  statusPanels: [
    { statusPanel: "agTotalAndFilteredRowCountComponent", align: "left" as const },
    { statusPanel: "agSelectedRowCountComponent", align: "left" as const },
  ],
};
