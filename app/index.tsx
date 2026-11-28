import { View, ActivityIndicator } from 'react-native';

export default function Home() {
  return (
    <View className="flex-1 bg-background items-center justify-center">
      <ActivityIndicator size="large" color="#1E3A8A" />
    </View>
  );
}
