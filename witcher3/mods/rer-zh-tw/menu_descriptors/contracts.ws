class RER_ContractsMenuDescriptor extends SU_MenuDescriptor {
  public function build() {
    this.onHover('RERcontractsGenerationSeed', "<font color='#CD7D03'>種子</font>控制模組產生委託的隨機性。理論上不需要更改，除非你要開新的一輪遊戲，並且想百分之百確定不會拿到跟上一輪一樣的委託。這種情況只會發生在速通：每一步都一模一樣，抵達告示板的遊戲時間也幾乎相同。");
  }
  
}


@wrapMethod(CR4IngameMenu)
function SU_onMenuEntered(menu: string, out descriptors: array<SU_MenuDescriptor>) {
  wrappedMethod(menu, descriptors);
  if (menu=="rer_contracts_settings") {
    descriptors.PushBack(new RER_ContractsMenuDescriptor in this);
  }
  
}

