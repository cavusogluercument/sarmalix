# Emülatörde çalıştır + ekran görüntüsü al

`capture.sh` APK'yı emülatöre kurar, ekranları gezer, PNG alır ve `report.md` üretir.
Çökme (FATAL EXCEPTION/ANR), WebView konsol hataları, durum çubuğu çakışması ve ölü süreç kontrol edilir.

## GitHub'da (önerilen, bilgisayar gerekmez)
Actions → "Emülatör testi ve ekran görüntüleri" → Run workflow.
API 29/34/36 için çalışır; rapor iş özetinde, PNG'ler `emulator-api-XX` artifact'ında.

## Yerelde
adb ve çalışan emülatör/cihaz gerekir (Node 18+):

    bash scripts/emulator/capture.sh android/app/build/outputs/apk/debug/app-debug.apk out

Birden çok cihaz varsa `ANDROID_SERIAL=emulator-5554` verin.

Not: Betik uiautomator metinlerine dayanır; arayüz metinleri değişirse `capture.sh` içindeki metinleri güncelleyin.
