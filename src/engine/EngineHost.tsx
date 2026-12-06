import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { attachSender, handleEngineMessage } from './engine';

// Невидимый WebView со Stockfish. Файлы лежат в android/app/src/main/assets/engine (плагин withEngineAssets).
export function EngineHost() {
  const ref = useRef<WebView>(null);

  useEffect(() => {
    attachSender((js) => ref.current?.injectJavaScript(js));
    return () => attachSender(null);
  }, []);

  return (
    <View style={{ width: 1, height: 1, position: 'absolute', opacity: 0, left: -10, top: -10 }} pointerEvents="none">
      <WebView
        ref={ref}
        source={{ uri: 'file:///android_asset/engine/index.html' }}
        originWhitelist={['*']}
        javaScriptEnabled
        allowFileAccess
        allowFileAccessFromFileURLs
        allowUniversalAccessFromFileURLs
        onMessage={(e) => handleEngineMessage(e.nativeEvent.data)}
        onContentProcessDidTerminate={() => ref.current?.reload()}
        onRenderProcessGone={() => {
          ref.current?.reload();
          return true;
        }}
        style={{ width: 1, height: 1 }}
      />
    </View>
  );
}
