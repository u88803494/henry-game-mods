use ree_pak_core::utf16_hash::Utf16HashExt;
fn main() {
    let path = "natives/mac/_chainsaw/appsystem/ui/userdata/ingameshoprewardsettinguserdata.user.2";
    let h = path.hash_mixed();
    println!("path = {}", path);
    println!("hash_mixed = 0x{:016X}", h);
    println!("lower32 = 0x{:08X}", h & 0xFFFFFFFF);
    println!("upper32 = 0x{:08X}", h >> 32);
    println!("LE bytes: {:02X?}", h.to_le_bytes());
}
