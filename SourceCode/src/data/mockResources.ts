import type { ResourceSummary } from "@/types/resource";

// TEMPORARY MOCK DATA
// These arrays stand in for GET /api/resources/saved and
// GET /api/resources/recent, which don't exist on the backend yet.
// They follow the real ResourceSummary type so swapping in live API
// data later is a drop-in change — no component changes required.

export const mockSavedResources: ResourceSummary[] = [
  {
    id: "saved-1",
    title: "Graph Algorithms - Shortest Path",
    author: "Ananya Rao",
    fileTypes: ["pdf", "doc"],
    tags: ["DSA", "Sem 5"],
    savedByCurrentUser: true,
  },
  {
    id: "saved-2",
    title: "Dynamic Programming Cheatsheet",
    author: "Karthik Reddy",
    fileTypes: ["pdf"],
    tags: ["DSA", "Interview Prep"],
    savedByCurrentUser: true,
  },
  {
    id: "saved-3",
    title: "DBMS Normalization Notes",
    author: "Sneha Iyer",
    fileTypes: ["doc", "ppt"],
    tags: ["DBMS", "Sem 4"],
    savedByCurrentUser: true,
  },
  {
    id: "saved-4",
    title: "System Design Primer",
    author: "Rahul Verma",
    fileTypes: ["link", "pdf"],
    tags: ["System Design"],
    savedByCurrentUser: true,
  },
];

export const mockRecentlyViewedResources: ResourceSummary[] = [
  {
    id: "recent-1",
    title: "OS Scheduling Algorithms",
    author: "Priya Nair",
    fileTypes: ["ppt", "pdf"],
    tags: ["OS", "Sem 4"],
    savedByCurrentUser: false,
  },
  {
    id: "recent-2",
    title: "React Hooks Deep Dive",
    author: "Aditya Kumar",
    fileTypes: ["ppt", "link"],
    tags: ["Web Dev"],
    savedByCurrentUser: false,
  },
  {
    id: "recent-3",
    title: "Computer Networks - TCP/IP",
    author: "Meera Pillai",
    fileTypes: ["ppt", "pdf"],
    tags: ["CN", "Sem 5"],
    savedByCurrentUser: false,
  },
  {
    id: "recent-4",
    title: "Excel for Data Analysis",
    author: "Vikram Singh",
    fileTypes: ["xls"],
    tags: ["Data Analysis"],
    savedByCurrentUser: true,
  },
];

// Combined catalog used by the Browse page. Reuses the same items (and
// ids) as the saved/recently-viewed lists above so following a card
// into /resource/[id] always resolves to real mock detail data — see
// src/data/mockResourceDetails.ts. Swap this out once GET /api/resources
// exists on the backend (see fetchResources in src/lib/api.ts).
export const mockAllResources: ResourceSummary[] = [
  ...mockSavedResources,
  ...mockRecentlyViewedResources,
];
