# Infrastructure

초기 배포 단위는 작게 유지합니다.

- Firebase Auth, App Check, Firestore, FCM, Crashlytics, Remote Config, Hosting
- Cloud Storage raw telemetry batches with lifecycle rules
- scale-to-zero Go Cloud Run telemetry gateway
- optional BigQuery partitioned analytics when justified by usage
- institution console/API
- ML batch/evaluation job using approved Storage/BigQuery snapshots
- OpenTelemetry-compatible traces and metrics

`telemetry-storage-lifecycle.json`은 원본 위치 batch와 manifest를 30일 뒤
삭제 대상으로 전환한다. 운영 bucket은 uniform access와 public access prevention을
사용하며 client 계정에는 object 권한을 부여하지 않는다. provider soft-delete
기간은 별도 운영 설정으로 확인하고 개인정보 처리방침의 실제 물리 삭제 기간에
반영한다.

원본 위치와 실제 사용자 데이터는 로컬 저장소나 Git에 커밋하지 않습니다. 합성 fixture는 명시적인 synthetic label과 함께 별도 관리합니다.
