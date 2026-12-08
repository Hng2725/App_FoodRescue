import {createContext, useContext, type PropsWithChildren} from 'react';
import {colors, radii, spacing} from './tokens';

const theme = {colors, spacing, radii};
const ThemeContext = createContext(theme);
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({children}: PropsWithChildren) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
