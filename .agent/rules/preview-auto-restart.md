# 로컬 프리뷰 서버 자동 재시작 규칙 (pet-focus-timer)

이 프로젝트(`pet-focus-timer`)에서 시스템 재시작 등으로 백그라운드 작업이 중단되었다는 알림을 받으면, 사용자가 별도로 요청하지 않아도 로컬 프리뷰 서버를 즉시 다시 실행합니다.

1. **자동 재시작 실행**:
   - `powershell -NoProfile -ExecutionPolicy Bypass -File "scripts/preview-server.ps1" -Port 5173`
   - 반드시 데몬(`IsDaemon: true`) 및 샌드박스 외부(`BypassSandbox: true`)로 실행하여 사용자의 브라우저에서 `http://localhost:5173/`로 바로 접속 가능하도록 유지합니다.
2. **라이브 리로드 지원**:
   - `scripts/preview-server.ps1`는 `/__version` 엔드포인트를 제공하므로, 서버가 재시작되면 이미 열려 있던 브라우저 탭도 자동으로 새로고침됩니다.
3. **간결한 안내**:
   - 재시작이 완료되면 `http://localhost:5173/` 프리뷰 서버가 자동 복구되었음을 한 줄로 안내합니다.
