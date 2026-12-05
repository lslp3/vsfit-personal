import { createNavigationContainerRef, CommonActions } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

export function navigate(name: string, params?: object) {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(CommonActions.navigate({ name, params }));
  }
}

export function goBack(fallbackTab?: string) {
  if (!navigationRef.isReady()) return;
  if (navigationRef.canGoBack()) {
    navigationRef.goBack();
    return;
  }
  // Deep link/reload direto na tela secundária: não há histórico para voltar.
  // Leva para a aba principal correspondente em vez de deixar o botão inerte.
  navigationRef.dispatch(CommonActions.navigate({
    name: 'Tabs',
    params: { screen: fallbackTab ?? 'Dash' },
  }));
}
