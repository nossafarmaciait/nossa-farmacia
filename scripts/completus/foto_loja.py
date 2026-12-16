#!/usr/bin/env python3
"""
Originais de um produto Completus que não tem render 3D, a partir da fotografia da Farmácia Online
(a embalagem sobre fundo branco).

Escreve em assets/<pasta>/ os dois ficheiros que o imagens.py espera de qualquer produto:
  recorte.png   a embalagem sem fundo
  estudio.png   a embalagem sobre um fundo cinzento de estúdio, parecido com o dos renders

Uso: python3 scripts/completus/foto_loja.py <fotografia> <pasta em assets>
     (ex.: python3 scripts/completus/foto_loja.py ~/Downloads/6621227_1.jpg Loja_Detox_Burn)
Depois: acrescentar o produto ao angulos.json (capa "estudio.png", recorte "recorte.png", sem ângulos)
e correr python3 scripts/completus/imagens.py
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parents[2] / 'assets'

AMPLIACAO = 2                # as fotografias da loja têm 900 px: ampliadas, a capa de 1200 px não fica serrilhada
BRANCO_MINIMO = 236          # um píxel é fundo se os três canais passarem deste valor…
FUNDO, EMBALAGEM = 0, 255    # …e estiver ligado à margem da fotografia (o branco do rótulo não é fundo)
CINZENTO_TOPO, CINZENTO_BASE = 184, 230   # o degradé do fundo dos renders, de cima para baixo
ALTURA_DA_EMBALAGEM = 0.5    # parte da altura do estúdio ocupada pela embalagem: sobra fundo para o imagens.py cortar
OPACIDADE_DA_SOMBRA = 70


def mascara_da_embalagem(fotografia):
    """Opaca na embalagem e transparente no fundo branco que toca na margem da fotografia."""
    vermelho, verde, azul = fotografia.split()
    canal_mais_escuro = ImageChops.darker(ImageChops.darker(vermelho, verde), azul)
    mascara = canal_mais_escuro.point(lambda valor: FUNDO if valor >= BRANCO_MINIMO else EMBALAGEM)
    # com uma moldura de fundo à volta, um só preenchimento a partir do canto chega a todo o fundo exterior
    moldura = Image.new('L', (mascara.width + 2, mascara.height + 2), FUNDO)
    moldura.paste(mascara, (1, 1))
    marca_de_exterior = 128
    ImageDraw.floodfill(moldura, (0, 0), marca_de_exterior)
    exterior = moldura.crop((1, 1, mascara.width + 1, mascara.height + 1))
    opaca = exterior.point(lambda valor: FUNDO if valor == marca_de_exterior else EMBALAGEM)
    sem_rebordo_branco = opaca.filter(ImageFilter.MinFilter(5))
    return sem_rebordo_branco.filter(ImageFilter.GaussianBlur(1.2))


def recortar(fotografia):
    """A embalagem sem fundo, ampliada e cortada à sua volta."""
    ampliada = fotografia.resize((fotografia.width * AMPLIACAO, fotografia.height * AMPLIACAO), Image.LANCZOS)
    recorte = ampliada.convert('RGBA')
    recorte.putalpha(mascara_da_embalagem(ampliada))
    return recorte.crop(recorte.getchannel('A').getbbox())


def fundo_de_estudio(lado):
    """Quadrado cinzento, mais escuro em cima, como o fundo dos renders."""
    degrade = Image.linear_gradient('L').resize((lado, lado))
    amplitude = CINZENTO_BASE - CINZENTO_TOPO
    return degrade.point(lambda valor: CINZENTO_TOPO + valor * amplitude // 255).convert('RGB')


def sombra_de_contacto(lado, centro_horizontal, base, largura_da_embalagem):
    """Mancha suave no chão, por baixo da embalagem."""
    sombra = Image.new('L', (lado, lado), 0)
    meia_largura, meia_altura = largura_da_embalagem * 0.55, largura_da_embalagem * 0.07
    ImageDraw.Draw(sombra).ellipse(
        (centro_horizontal - meia_largura, base - meia_altura, centro_horizontal + meia_largura, base + meia_altura),
        fill=OPACIDADE_DA_SOMBRA)
    return sombra.filter(ImageFilter.GaussianBlur(largura_da_embalagem * 0.06))


def por_em_estudio(recorte):
    """A embalagem ao centro de um fundo de estúdio, com a sombra por baixo."""
    lado = round(recorte.height / ALTURA_DA_EMBALAGEM)
    esquerda, topo = (lado - recorte.width) // 2, (lado - recorte.height) // 2
    estudio = fundo_de_estudio(lado)
    sombra = sombra_de_contacto(lado, lado // 2, topo + recorte.height, recorte.width)
    estudio.paste(Image.new('RGB', (lado, lado), (0, 0, 0)), mask=sombra)
    estudio.paste(recorte, (esquerda, topo), mask=recorte)
    return estudio


def preparar_originais(caminho_da_fotografia, pasta_em_assets):
    destino = ASSETS / pasta_em_assets
    destino.mkdir(parents=True, exist_ok=True)
    recorte = recortar(Image.open(caminho_da_fotografia).convert('RGB'))
    recorte.save(destino / 'recorte.png')
    por_em_estudio(recorte).save(destino / 'estudio.png')
    print(f'{pasta_em_assets}: recorte.png ({recorte.width}x{recorte.height}) e estudio.png')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    preparar_originais(Path(sys.argv[1]).expanduser(), sys.argv[2])
