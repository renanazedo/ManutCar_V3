import { Stack } from 'expo-router';
import { Providers } from 'nativewind';
import { useFonts } from 'expo-font';
import { SplashScreen } from 'expo-splash-screen';
import { 
  Inter_400Regular, 
  Inter_500Medium, 
  Inter_600SemiBold, 
  Inter_700Bold 
} from '@expo-google-fonts/inter';
import './global.css';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded) return null;

  SplashScreen.hideAsync();

  return (
    <Providers>
      <View className="flex-1 bg-background">
        <Stack 
          screenOptions={{ 
            headerShown: false
          }} 
        >
          <Stack.Screen name="(auth)" options={{ presentation: 'modal' }} />
          <Stack.Screen name="(app)" />
          <Stack.Screen name="index" />
          <Stack.Screen name="+not-found" />
        </Stack>
      </View>
    </Providers>
  );
}
