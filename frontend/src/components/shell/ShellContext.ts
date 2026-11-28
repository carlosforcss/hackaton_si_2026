import { createContext, useContext } from "react";

export type ShellApi = { openPalette: () => void; openShortcuts: () => void };

export const ShellContext = createContext<ShellApi>({ openPalette: () => {}, openShortcuts: () => {} });

export const useShell = () => useContext(ShellContext);
