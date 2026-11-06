class RER_MainMenuDescriptor extends SU_MenuDescriptor {
  public function build() {
    this.onHover('RERperformanceMode', "開啟<font color='#CD7D03'>效能模式</font>後，模組會改變運作方式，更重視效能：有時會忽略選單裡的數值、改用內建值，或停用生態系統等功能，犧牲一些沉浸感換取更流暢的體驗。只有在 CPU 滿載、造成畫面掉幀時，這個選項才有幫助。<br/><br/>變更這個選項後，要重新讀取存檔才會生效。");
    this.onHover('RERmenuPreset', "把這個選項設成<font color='#CD7D03'>保留目前設定</font>以外的值，模組會在下次讀取存檔時，依所選的預設組合更新所有設定。模組不必先啟用，這個選項也會生效；事實上，套用預設組合後模組會自動啟用。");
    this.onHoverDynamic('RERgeneralIntensity', "這個滑桿可以一次加快或放慢模組裡的所有系統，各系統的數值都會乘上這裡設定的百分比。<br/><br/>如果覺得事情太多，調到 50% 就好；想要模組的內容更多，調到 200% 就行了。");
  }
  
  protected function dynamicDescription(menu: string, option: name, description: string): string {
    var value: float;
    if (option=='RERgeneralIntensity') {
      value = RER_menuFloat('RERmain', option, 100.0);
      if (value>200.0) {
        return description+"<br/><br/>超過 200% 會產生大量生怪，可能造成效能問題，請相應調整遭遇設定，特別是自動清除距離（調低）。";
      }
      
    }
    
    return description;
  }
  
}


@wrapMethod(CR4IngameMenu)
function SU_onMenuEntered(menu: string, out descriptors: array<SU_MenuDescriptor>) {
  wrappedMethod(menu, descriptors);
  if (menu=="rer_main_settings") {
    descriptors.PushBack(new RER_MainMenuDescriptor in this);
  }
  
}

