@echo off
rem Odatlar ilovasi - Windows uchun ishga tushiruvchi
cd /d "%~dp0"
where python >nul 2>nul
if not errorlevel 1 goto run
where py >nul 2>nul
if not errorlevel 1 goto runpy
echo Python topilmadi. Ilova to'g'ridan-to'g'ri brauzerda ochiladi.
echo Eslatma: "O'rnatish" va offline rejim uchun Chrome/Edge da saytni
echo HTTPS yoki localhost orqali ochish kerak (README.md ga qarang).
start "" "%~dp0index.html"
goto :eof

:run
python serve.py
goto :eof

:runpy
py -3 serve.py
