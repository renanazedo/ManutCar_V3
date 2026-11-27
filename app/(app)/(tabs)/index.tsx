import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function Dashboard() {
  const router = useRouter();

  return (
    <View className="flex-1 bg-background p-4">
      <View className="flex-row justify-between items-center mb-6">
        <Text className="text-2xl font-bold text-text">Dashboard</Text>
        <TouchableOpacity
          onPress={() => router.push('/(app)/(tabs)/vehicles/new')}
          className="bg-primary p-3 rounded-full shadow-lg"
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View className="space-y-4">
        <View className="bg-surface rounded-xl p-4 border border-border">
          <Text className="text-lg font-semibold text-text mb-2">Resumo Geral</Text>
          <View className="flex-row justify-between">
            <View>
              <Text className="text-textSecondary text-sm">Veículos cadastrados</Text>
              <Text className="text-2xl font-bold text-text">0</Text>
            </View>
            <View className="items-end">
              <Text className="text-textSecondary text-sm">Total gasto este mês</Text>
              <Text className="text-2xl font-bold text-text">R$ 0,00</Text>
            </View>
          </View>
        </View>

        <View className="bg-surface rounded-xl p-4 border border-border">
          <Text className="text-lg font-semibold text-text mb-2">Próximas Manutenções</Text>
          <Text className="text-textSecondary text-center py-4">Nenhuma manutenção agendada</Text>
        </View>

        <View className="bg-surface rounded-xl p-4 border border-border">
          <Text className="text-lg font-semibold text-text mb-2">Últimos Abastecimentos</Text>
          <Text className="text-textSecondary text-center py-4">Nenhum abastecimento registrado</Text>
        </View>
      </View>
    </View>
  );
}
