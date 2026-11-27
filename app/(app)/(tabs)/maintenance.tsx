import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function Maintenance() {
  const router = useRouter();

  const handleNewMaintenance = () => {
    router.push('/(app)/(tabs)/maintenance/new');
  };

  return (
    <View className="flex-1 bg-background p-4">
      <View className="flex-row justify-between items-center mb-6">
        <Text className="text-2xl font-bold text-text">Manutenções</Text>
        <TouchableOpacity
          onPress={handleNewMaintenance}
          className="bg-primary p-3 rounded-full shadow-lg"
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View className="bg-surface rounded-xl p-4 border border-border">
        <Text className="text-textSecondary text-center py-8">
          Nenhuma manutenção registrada
        </Text>
        <TouchableOpacity
          onPress={handleNewMaintenance}
          className="mt-4 flex-row items-center justify-center gap-2 bg-primary/10 p-3 rounded-lg border border-primary"
        >
          <Ionicons name="add-circle-outline" size={20} color="#1E3A8A" />
          <Text className="text-primary font-medium">Registrar manutenção</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
