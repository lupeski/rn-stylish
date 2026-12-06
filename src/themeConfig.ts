import {
	Theme,
	ThemeConfig,
	NamedStyles,
	ThemedStylesHook,
	ThemeStyle,
} from './types';
import {StyleSheet, useColorScheme, Appearance} from 'react-native';
import {useMemo, useEffect} from 'react';
import {useAtom, useAtomValue, atom, createStore} from 'jotai';
import {createThemeModeAtom, ThemeMode} from './themeAtom';

export function configureTheme<
	ThemeStylesType extends Record<string, any>,
	StaticStylesType extends Record<string, any>
>(config: ThemeConfig<ThemeStylesType, StaticStylesType>) {
	// Check if this is single-theme mode or dual-theme mode
	const hasLightTheme = 'lightThemeStyles' in config;
	const hasDarkTheme = 'darkThemeStyles' in config;

	// Validate theme configuration
	if (hasLightTheme && !hasDarkTheme) {
		throw new Error(
			'rn-stylish: lightThemeStyles provided without darkThemeStyles. ' +
				'Either provide both for dual-theme mode, or use only staticStyles for single-theme mode.'
		);
	}

	if (!hasLightTheme && hasDarkTheme) {
		throw new Error(
			'rn-stylish: darkThemeStyles provided without lightThemeStyles. ' +
				'Either provide both for dual-theme mode, or use only staticStyles for single-theme mode.'
		);
	}

	const isSingleThemeMode = !hasLightTheme && !hasDarkTheme;

	let lightThemeStyles =
		'lightThemeStyles' in config
			? config.lightThemeStyles
			: ({} as ThemeStylesType);
	let darkThemeStyles =
		'darkThemeStyles' in config
			? config.darkThemeStyles
			: ({} as ThemeStylesType);
	let staticStyles = config.staticStyles;
	const initialMode = 'initialMode' in config ? config.initialMode : 'system';

	// Create the theme atom with the specified initial mode
	// const themeModeAtom = atom('system');
	const themeModeAtom = createThemeModeAtom(initialMode || 'system');

	// Counter atom to trigger re-renders when themes are updated
	const themeVersionAtom = atom(0);

	// Create a Jotai store instance for this theme configuration
	const store = createStore();

	// Function to update theme configuration dynamically
	function updateThemeConfig(
		newConfig: Partial<ThemeConfig<ThemeStylesType, StaticStylesType>>
	) {
		if ('lightThemeStyles' in newConfig && newConfig.lightThemeStyles) {
			lightThemeStyles = newConfig.lightThemeStyles;
		}
		if ('darkThemeStyles' in newConfig && newConfig.darkThemeStyles) {
			darkThemeStyles = newConfig.darkThemeStyles;
		}
		if ('staticStyles' in newConfig && newConfig.staticStyles) {
			staticStyles = newConfig.staticStyles;
		}

		// Trigger re-renders by incrementing the version using the store
		const currentVersion = store.get(themeVersionAtom);
		store.set(themeVersionAtom, currentVersion + 1);
	}

	// Track if initial appearance has been set
	let isInitialAppearanceSet = false;

	// Create useThemeControl hook
	function useThemeControl() {
		const [themeMode, _setThemeMode] = useAtom<ThemeMode>(themeModeAtom);

		const systemScheme = useColorScheme();

		let themeStyle: ThemeStyle;
		if (themeMode === 'system') {
			themeStyle = systemScheme ?? null;
		} else {
			themeStyle = themeMode;
		}

		// Set Appearance only once on initial mount
		useEffect(() => {
			if (!isInitialAppearanceSet) {
				const appearanceStyle = themeStyle === null ? 'auto' : themeStyle;
				Appearance.setColorScheme(appearanceStyle);
				isInitialAppearanceSet = true;
			}
		}, []);

		// Wrapper around setThemeMode that also updates Appearance
		const setThemeMode = (mode: ThemeMode) => {
			_setThemeMode(mode);
			// Calculate the resulting themeStyle
			const resultingThemeStyle = mode === 'system' ? (systemScheme ?? 'auto') : mode;
			Appearance.setColorScheme(resultingThemeStyle);
		};

		const resetThemeMode = () => {
			const mode = initialMode || 'system';
			_setThemeMode(mode);
			const resultingThemeStyle = mode === 'system' ? (systemScheme ?? 'auto') : mode;
			Appearance.setColorScheme(resultingThemeStyle);
		};

		return {themeMode, setThemeMode, resetThemeMode, themeStyle};
	}

	// Create the themed styles function with the configured themes
	function createThemedStyles<
		Props extends Record<string, any> = Record<string, any>,
		Styles extends NamedStyles<Styles> = NamedStyles<any>
	>(
		stylesFn: (
			theme: Theme<ThemeStylesType, StaticStylesType>,
			props: Props
		) => Styles
	) {
		return (
			props?: Props
		): ThemedStylesHook<Styles, ThemeStylesType, StaticStylesType> => {
			const systemScheme = useColorScheme();
			const mode = useAtomValue(themeModeAtom);
			const themeVersion = useAtomValue(themeVersionAtom, {store});

			// Memoize activeTheme to prevent unnecessary re-renders
			const activeTheme = useMemo(() => {
				if (isSingleThemeMode) {
					return {
						themeStyles: {} as ThemeStylesType,
						staticStyles,
					};
				} else {
					if (mode === 'light') {
						return {themeStyles: lightThemeStyles, staticStyles};
					} else if (mode === 'dark') {
						return {themeStyles: darkThemeStyles, staticStyles};
					} else {
						const themeStyles =
							systemScheme === 'dark' ? darkThemeStyles : lightThemeStyles;
						return {themeStyles, staticStyles};
					}
				}
			}, [mode, systemScheme, themeVersion]);

			// Base styles (with optional props)
			const styles = useMemo(() => {
				return StyleSheet.create(stylesFn(activeTheme, (props ?? {}) as Props));
			}, [activeTheme, props]);

			// Helper for generating styles dynamically
			const getDynamicStyles = (dynamicProps: Props) => {
				return StyleSheet.create(stylesFn(activeTheme, dynamicProps));
			};

			return {styles, getDynamicStyles, theme: activeTheme};
		};
	}

	return {
		createThemedStyles,
		useThemeControl,
		updateThemeConfig,
	};
}
