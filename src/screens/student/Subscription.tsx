import React from 'react';
import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, T } from '../../theme';
import { Btn, Card, Kicker, Row, Screen } from '../../components/ui';
import { openModal } from '../../state/uiStore';

/** Destino "Planos" da barra do aluno. Apenas estrutura visual: sem provedor ou cobrança. */
export default function Subscription() {
  return (
    <Screen>
      <Kicker>assinatura</Kicker>
      <Text style={[T.small, { marginTop: 6 }]}>
        A estrutura visual dos planos está disponível. Nenhum provedor de pagamento está conectado e nenhuma cobrança será feita.
      </Text>

      <Card accent={C.orange} style={{ marginTop: 20 }}>
        <Row gap={11}>
          <Ionicons name="ribbon-outline" size={22} color={C.orange} />
          <Text style={T.h2}>VSFIT Pro</Text>
        </Row>
        <Text style={[T.body, { marginTop: 12 }]}>Planos e cobrança em configuração.</Text>
        <Text style={[T.tiny, { marginTop: 6 }]}>
          O bloqueio funcional atual permanece ativo até autorização específica.
        </Text>
        <Btn
          label="Ver status da configuração"
          icon="information-circle-outline"
          variant="quiet"
          style={{ marginTop: 12 }}
          onPress={() => openModal({ type: 'plans' })}
        />
      </Card>
    </Screen>
  );
}
