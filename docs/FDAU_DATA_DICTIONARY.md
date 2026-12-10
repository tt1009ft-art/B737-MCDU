# FDAU parameter dictionary

`systems/acms/recorder.js` の `parameters()` が正本。各Parameterにはsource system/channel、unit、value、validity、UTC・simulation timeを設定する。N1、N1 target、燃料、重量、フラップ、速度、位置、ADRについては既存共有状態。N2、EGT、FF、油系、RA、G、APU等はTraining入力を指定した場合のみ値を供給する。未入力／未モデルはUNAVAILABLE。IR/ADRの故障は別々に反映。

DITS訓練用アドレスは001/0/1/SIM=GSPD、002/0/1/SIM=ALT、003/0/1/SIM=N1-L、003/1/1/SIM=N1-R。QARは subframe 1/word 1–3=ISFC/GSPD/ALT、2/1=N1-L、3/1=N1-R。実機ARINC Label、word、parity、formatはUNVERIFIED。実機Bit Allocationを使用していない。
