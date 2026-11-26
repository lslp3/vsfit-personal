import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Btn, Card, Kicker, Screen } from '../components/ui';
import { LegalDocumentKey, legalDocuments } from '../legal/documents';
import { C, S, T } from '../theme';

export default function Legal({
  documentKey,
  onBack,
}: {
  documentKey: LegalDocumentKey;
  onBack: () => void;
}) {
  const document = legalDocuments[documentKey];

  return (
    <Screen>
      <Btn label="Voltar" icon="arrow-back" variant="quiet" size="sm" onPress={onBack} />
      <View style={{ marginTop: S.md }}>
        <Kicker>VSFIT PERSONAL</Kicker>
      </View>
      <Text style={[T.hero, { marginTop: 6 }]}>{document.title}</Text>
      <Text style={[T.tiny, { color: C.amber, marginTop: 6 }]}>{document.updated}</Text>
      <Card style={{ marginTop: S.md, borderColor: C.amber }}>
        <Text style={[T.small, { color: C.amber }]}>
          Documento preliminar. O endereço do responsável ainda precisa ser incluído antes da publicação. Confirme a região Supabase e os fornecedores de dados, e faça revisão jurídica antes do lançamento.
        </Text>
      </Card>
      <View style={{ gap: 12, marginTop: S.md, paddingBottom: S.xl }}>
        {document.sections.map((section) => (
          <Card key={section.title}>
            <Text style={T.h3}>{section.title}</Text>
            <Text style={[T.body, { marginTop: 7, lineHeight: 22 }]}>{section.body}</Text>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
