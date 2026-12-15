// Shared layout for the admin page grids (users, roles, reports, categories, AI fragments, audit log).
//
// The lists scroll instead of paging: the grid only draws the rows in view, so a long
// list costs nothing, and search, sort and select-all work over everything at once.

/**
 * The grid's height on phone-width screens and before FillHeight has measured the
 * window. On wider screens FillHeight gives the grid exactly the room left below its
 * toolbar, so the grid's own scrollbar is the only one needed.
 */
export const ADMIN_GRID_HEIGHT = "h-[70vh] min-h-[360px]";

/** Row counts at the bottom of the grid, in place of the pager: total, filtered, selected. */
export const ADMIN_STATUS_BAR = {
  statusPanels: [
    { statusPanel: "agTotalAndFilteredRowCountComponent", align: "left" as const },
    { statusPanel: "agSelectedRowCountComponent", align: "left" as const },
  ],
};
