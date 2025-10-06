// contexts/ThemeContext.js
import React, { createContext, useState, useContext } from "react";
import { Appearance } from "react-native";

const ThemeContext = createContext();

const lightColors = {
  background: "#f5f7fa",
  card: "#ffffff",
  text: "#1c1c1c",
  primary: "#1976d2", // mavi
  profit: "#4caf50",
  loss: "#e53935",
};

const darkColors = {
  background: "#121212",
  card: "#1e1e1e",
  text: "#ffffff",
  primary: "#90caf9", // açık mavi
  profit: "#81c784",
  loss: "#ef5350",
};

export function ThemeProvider({ children }) {
  const systemTheme = Appearance.getColorScheme();
  const [theme, setTheme] = useState(systemTheme || "light");

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  const colors = theme === "light" ? lightColors : darkColors;

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, colors }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
