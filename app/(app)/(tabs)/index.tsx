import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';

export default function Dashboard() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    // O redirect é automático via AuthContext no _layout
  };

  return (
    <View className="flex-1 bg-background p-4">
      {/* Header com email do usuário e botão Sair */}
      <View className="flex-row justify-between items-center mb-6">
        <View>
          <Text className="text-2xl font-bold text-text">Dashboard</Text>
          <Text className="text-sm text-textSecondary">{user?.email}</Text>
        </View>
        <TouchableOpacity
          onPress={handleSignOut}
          className="bg-red-500 px-4 py-2 rounded-lg shadow-md"
        >
          <Text className="text-white font-semibold">Sair</Text>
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
