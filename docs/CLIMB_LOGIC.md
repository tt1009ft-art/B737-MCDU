# CLB — D18-16

**DOCUMENTED（提供仕様）** RTA CLBの2RはTime Error、CRZ CLBの3Rは風、4RはSaving／Penalty。ENG OUTはアドバイザリで、新規VNAVエンゲージを抑止する。

**SIMULATED** CLBキーはページを開く。4LからCLB MODESを開き、ECON、MAX ANGLE、MAX RATE、RTA、ENG OUTを選択する。2LでIASまたはMachを入力するとMANUAL SPDに切り替わる。設定上限・ウェイポイント速度制約・任意のCLB高度別速度制限を独立に評価する。CLBの初期状態に240 kt制限は設定しない。MAX ANGLEとMAX RATEは別々の速度目標と上昇率を使う。活動中のウェイポイントへのDTG／ETA、上昇率による予測未達量、T/C、N1を表示する。

CRZから高い巡航高度を要求するとCRZ CLBを表示する。要求高度、確定巡航高度、MCP高度、実高度は独立。ALT INTVとMCP高度の許可が揃った場合にCRUISE_CLIMBへ移行し、巡航スケジュールを使用する。入力による実位置・速度・高度の変更は発生しない。

**UNVERIFIED** 通常ページのLSK配置、実機の費用最適化、上昇率・推力曲線、未達の符号・丸め、ENG OUTの既存VNAV解除条件。LSK別の暫定配置は [CDU検証マトリックス](CDU_VERIFICATION_MATRIX.md)。
