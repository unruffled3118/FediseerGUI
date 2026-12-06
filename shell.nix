{ pkgs ? import <nixpkgs> {} }:
pkgs.mkShell {
    nativeBuildInputs = with pkgs.buildPackages; [
      git
      nodejs_22
      nodePackages."@angular/cli"
      yarn
    ];
    shellHook = ''
      source <(ng completion script)
    '';
}
