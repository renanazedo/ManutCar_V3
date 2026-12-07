import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ActivityIndicator, Alert, Linking, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

type Plan = 'monthly' | 'annual';
type PaymentMethod = 'card' | 'pix';

interface UpgradeProModalProps {
  visible: boolean;
  onClose: () => void;
  initialReason?: string;
}

interface PlanConfig {
  label: string;
  price: string;
  period: string;
  badge?: string;
  stripePlan: Plan;
}

const PLANS: Record<Plan, PlanConfig> = {
  monthly: {
    label: 'Mensal',
    price: 'R$ 14,90',
    period: 'mês',
    stripePlan: 'monthly',
  },
  annual: {
    label: 'Anual',
    price: 'R$ 119,90',
    period: 'ano',
    badge: 'Economize 33%',
    stripePlan: 'annual',
  },
};

const BENEFITS = [
  'Veículos ilimitados',
  'Relatórios avançados PDF/Excel para IR',
  'Backup na nuvem (Supabase)',
];

export function UpgradeProModal({ visible, onClose, initialReason }: UpgradeProModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<Plan>('annual');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubscribe = async (method: PaymentMethod) => {
    setLoading(true);
    setError(null);

    try {
      // Tenta renovar a sessão primeiro (atualiza token expirado no localStorage)
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
      
      let session = refreshed?.session;
      
      // Fallback: se refreshSession não retornou sessão, tenta getSession
      if (!session) {
        const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession();
        session = currentSession;
      }

      if (!session?.access_token) {
        Alert.alert(
          'Sessão expirada',
          'Sua sessão expirou. Por favor, faça logout e login novamente para continuar.',
          [{ text: 'OK' }]
        );
        setLoading(false);
        return;
      }

      const { data, error: invokeError } = await supabase.functions.invoke('create-checkout', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: {
          plan: PLANS[selectedPlan].stripePlan,
          method,
          returnUrl: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });

      if (invokeError) {
        let errorMessage = invokeError.message || 'Erro ao criar checkout';
        
        if (typeof invokeError.context?.json === 'function') {
          try {
            const errorBody = await invokeError.context.json();
            if (errorBody?.error) {
              errorMessage = errorBody.error;
            } else if (errorBody?.message) {
              errorMessage = errorBody.message;
            }
          } catch {
            // Ignora erro de parsing, usa mensagem original
          }
        }
        
        throw new Error(errorMessage);
      }

      if (!data?.url) {
        throw new Error('URL de checkout não retornada');
      }

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.href = data.url;
      } else {
        const canOpen = await Linking.canOpenURL(data.url);
        if (canOpen) {
          await Linking.openURL(data.url);
        } else {
          throw new Error('Não foi possível abrir o link de pagamento');
        }
      }

      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro desconhecido ao processar pagamento';
      setError(message);
      Alert.alert('Erro no pagamento', message, [{ text: 'OK' }]);
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View className="flex-1 bg-black/50 justify-center items-center p-4">
        <View className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl">
          <View className="flex-row justify-between items-start mb-4">
            <Text className="text-2xl font-bold text-slate-900">ManutCar Pro</Text>
            <TouchableOpacity onPress={onClose} className="p-2">
              <Text className="text-2xl text-slate-500">×</Text>
            </TouchableOpacity>
          </View>

          {initialReason && (
            <View className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <Text className="text-sm text-amber-800">{initialReason}</Text>
            </View>
          )}

          <Text className="text-slate-600 mb-4">Desbloqueie todos os recursos:</Text>

          <View className="space-y-2 mb-6">
            {BENEFITS.map((benefit, index) => (
              <View key={index} className="flex-row items-center gap-3">
                <View className="w-5 h-5 bg-emerald-100 rounded-full flex items-center justify-center">
                  <Text className="text-emerald-600 text-xs font-bold">✓</Text>
                </View>
                <Text className="text-slate-700">{benefit}</Text>
              </View>
            ))}
          </View>

          <View className="mb-6">
            <Text className="text-sm font-medium text-slate-600 mb-3">Escolha seu plano</Text>
            <View className="flex-row gap-3">
              {(Object.keys(PLANS) as Plan[]).map((key) => {
                const plan = PLANS[key];
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setSelectedPlan(key)}
                    className={`flex-1 p-4 rounded-xl border-2 transition-colors ${
                      selectedPlan === key
                        ? 'bg-emerald-50 border-emerald-500'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <View className="flex-row justify-between items-start mb-2">
                      <Text className="font-semibold text-slate-900">{plan.label}</Text>
                      {plan.badge && (
                        <View className="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full">
                          {plan.badge}
                        </View>
                      )}
                    </View>
                    <View className="mb-1">
                      <Text className="text-2xl font-bold text-slate-900">{plan.price}</Text>
                      <Text className="text-sm text-slate-600">/{plan.period}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View className="space-y-3">
            <TouchableOpacity
              onPress={() => handleSubscribe('card')}
              disabled={loading}
              className="w-full bg-emerald-600 py-3 px-4 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <>
                  <Text className="text-white font-semibold text-base">Assinar no Cartão</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleSubscribe('pix')}
              disabled={loading}
              className="w-full bg-amber-500 py-3 px-4 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 border border-amber-300"
            >
              {loading ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <>
                  <Text className="text-white font-semibold text-base">
                    Pagar no Pix ({selectedPlan === 'annual' ? '365 dias' : '30 dias'})
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {error && (
            <View className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <Text className="text-sm text-red-700 text-center">{error}</Text>
            </View>
          )}

          <TouchableOpacity onPress={onClose} className="mt-4">
            <Text className="text-center text-slate-600 text-sm">Talvez depois</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
